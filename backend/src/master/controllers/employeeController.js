const Employee = require("../models/employeeSchema");
const User = require("../../models/User");
const bcrypt = require("bcryptjs");
const asyncHandler = require("../../utils/asyncHandler");
const base = require("./masterControllerFactory")(Employee, "Employee");

const syncAssignmentEligibility = async (user, employee) => {
  const current = Array.isArray(user.roles) ? user.roles : [];
  const otherRoles = current.filter(role => !["PARTNER", "MANAGER"].includes(role));
  const eligibleRoles = Array.isArray(employee.responsibleRoles) ? employee.responsibleRoles : [];
  user.roles = [...new Set([...otherRoles, ...eligibleRoles])];
  user.role = user.roles.includes("PARTNER") ? "PARTNER" : "EMPLOYEE";
  if (!user.userCategory) user.userCategory = "PROFESSIONAL_TEAM";
  await user.save();
};

exports.list = base.list;
exports.getById = base.getById;
exports.archive = base.archive;

exports.create = asyncHandler(async (req, res) => {
  const { loginPassword, loginEmail, ...employeePayload } = req.body;
  const email = String(loginEmail || employeePayload.email || "").trim().toLowerCase();
  if (!email) return res.status(400).json({ success:false, message:"Login email is required to create the employee login." });
  const existingUser = await User.findOne({ email });
  if (!existingUser && (!loginPassword || String(loginPassword).length < 8)) {
    return res.status(400).json({ success:false, message:"Set an initial login password of at least 8 characters." });
  }

  const employee = await Employee.create({ ...employeePayload, email });
  try {
    let user;
    if (existingUser) {
      existingUser.employeeId = employee._id;
      if (existingUser.role === "EMPLOYEE") existingUser.name = employee.name;
      if (loginPassword) {
        if (String(loginPassword).length < 8) throw new Error("Password must be at least 8 characters.");
        existingUser.password = await bcrypt.hash(String(loginPassword),12);
      }
      await syncAssignmentEligibility(existingUser, employee);
      user = existingUser;
    } else {
      const hashed = await bcrypt.hash(String(loginPassword), 12);
      user = await User.create({
        name: employee.name, email, password: hashed, role: employee.responsibleRoles?.includes("PARTNER") ? "PARTNER" : "EMPLOYEE",
        userCategory: "PROFESSIONAL_TEAM", roles: employee.responsibleRoles || [],
        employeeId: employee._id, permissions:[]
      });
    }
    return res.status(201).json({
      success:true, message:"Employee master and login account created. Assign section permissions in Employee Access.",
      data:employee,
      accessAccount:{id:user._id,email:user.email,role:user.role}
    });
  } catch (error) {
    await Employee.findByIdAndDelete(employee._id).catch(()=>{});
    throw error;
  }
});

exports.update = asyncHandler(async (req,res) => {
  const { loginPassword, loginEmail, ...changes } = req.body;
  if (loginEmail !== undefined) changes.email = String(loginEmail).trim().toLowerCase();
  const employee = await Employee.findByIdAndUpdate(req.params.id,{ $set:changes },{new:true,runValidators:true});
  if (!employee) return res.status(404).json({success:false,message:"Employee not found"});
  const email = String(employee.email||"").trim().toLowerCase();
  const linked = await User.findOne({employeeId:employee._id});
  if (linked) {
    linked.name=employee.name;
    if (email) linked.email=email;
    if (loginPassword) {
      if (String(loginPassword).length<8) return res.status(400).json({success:false,message:"Password must be at least 8 characters"});
      linked.password=await bcrypt.hash(String(loginPassword),12);
    }
    await syncAssignmentEligibility(linked, employee);
  }
  res.json({success:true,message:"Employee updated",data:employee});
});


// Import employee master rows from Excel/CSV. This imports master records only;
// login accounts and passwords remain managed separately in Employee Access.
const XLSX = require("xlsx");
const Department = require("../models/departmentSchema");
const Designation = require("../models/designationSchema");
const normalizeHeader = (value) => String(value || "").replace(/^\uFEFF/, "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
const cleanCell = (value) => {
  if (value === undefined || value === null) return "";
  const text = String(value).trim();
  return !text || ["—", "–", "-", "n/a", "na", "null", "undefined"].includes(text.toLowerCase()) ? "" : text;
};
const parseDate = (value) => {
  if (value === "" || value == null) return null;
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value;
  if (typeof value === "number") { const parsed = XLSX.SSF.parse_date_code(value); return parsed ? new Date(Date.UTC(parsed.y, parsed.m - 1, parsed.d)) : null; }
  const text = String(value).trim(); if (!text || ["—", "-"].includes(text)) return null;
  const parsed = new Date(text); return Number.isNaN(parsed.getTime()) ? null : parsed;
};
exports.importEmployees = asyncHandler(async (req, res) => {
  if (req.user?.role !== "ADMIN") return res.status(403).json({ success:false, message:"Only the System Admin can import employees." });
  if (!req.file?.buffer) return res.status(400).json({ success:false, message:"Please select an Excel (.xlsx/.xls) or CSV file." });
  const workbook = XLSX.read(req.file.buffer, { type:"buffer", cellDates:true });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!sheet) return res.status(400).json({ success:false, message:"The uploaded workbook has no worksheet." });
  const rawRows = XLSX.utils.sheet_to_json(sheet, { defval:"", raw:true, blankrows:false });
  if (!rawRows.length) return res.status(400).json({ success:false, message:"No employee rows were found. Check that the first row contains column headers." });
  const aliases = {
    name:["name","employeename","fullname"], email:["email","loginemail","emailid"], employeeCode:["employeecode","code","staffcode"],
    employeeClass:["employeeclass","class"], designation:["designation","designationname"], department:["department","departmentname"],
    qualification:["qualification"], dateOfBirth:["dateofbirth","dob"], dateOfJoining:["dateofjoining","joiningdate"], articleStartDate:["articlestartdate"],
    bankAccountNo:["bankaccountno","bankaccountnumber","accountno"], bankName:["bankname"], workStartTime:["workstarttime","starttime"], workEndTime:["workendtime","endtime"], status:["status","employeestatus"]
  };
  const departments = await Department.find({}).lean(); const designations = await Designation.find({}).lean();
  const lookup = (list, value) => { const needle=String(value||"").trim().toLowerCase(); if(!needle)return null; return list.find(x=>String(x.name||"").trim().toLowerCase()===needle || String(x.code||"").trim().toLowerCase()===needle)?._id || null; };
  let created=0, updated=0, skipped=0; const errors=[];
  for (let index=0; index<rawRows.length; index++) {
    const source=rawRows[index]; const normalized={};
    for (const [header,value] of Object.entries(source)) { const key=normalizeHeader(header); for (const [field,names] of Object.entries(aliases)) if(names.includes(key)){normalized[field]=value;break;} }
    const name=cleanCell(normalized.name); const email=cleanCell(normalized.email).toLowerCase(); const employeeCode=cleanCell(normalized.employeeCode).toUpperCase();
    if(!name){skipped++;errors.push({row:index+2,reason:"Employee Name is missing."});continue;}
    const payload={name,email,employeeCode,employeeClass:cleanCell(normalized.employeeClass),qualification:cleanCell(normalized.qualification),bankAccountNo:cleanCell(normalized.bankAccountNo),bankName:cleanCell(normalized.bankName),workStartTime:cleanCell(normalized.workStartTime),workEndTime:cleanCell(normalized.workEndTime),designation:lookup(designations,cleanCell(normalized.designation)),department:lookup(departments,cleanCell(normalized.department)),dateOfBirth:parseDate(normalized.dateOfBirth),dateOfJoining:parseDate(normalized.dateOfJoining),articleStartDate:parseDate(normalized.articleStartDate),status:cleanCell(normalized.status).toUpperCase()==="INACTIVE"?"INACTIVE":"ACTIVE"};
    Object.keys(payload).forEach(key=>{if(payload[key]==="")delete payload[key];});
    try {
      const query=employeeCode?{employeeCode}:email?{email}:null;
      const existing=query?await Employee.findOne(query):null;
      if(existing){Object.assign(existing,payload);await existing.save();updated++;}
      else {await Employee.create(payload);created++;}
    } catch(error) { skipped++; errors.push({row:index+2,reason:error.code===11000?"Duplicate Employee Code or Email.":error.message}); }
  }
  res.json({success:true,message:`Import finished: ${created} created, ${updated} updated, ${skipped} skipped.`,summary:{created,updated,skipped},errors:errors.slice(0,100)});
});
