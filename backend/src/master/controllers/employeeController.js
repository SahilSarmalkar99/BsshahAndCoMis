const Employee = require("../models/employeeSchema");
const User = require("../../models/User");
const bcrypt = require("bcryptjs");
const asyncHandler = require("../../utils/asyncHandler");
const base = require("./masterControllerFactory")(Employee, "Employee");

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
      await existingUser.save();
      user = existingUser;
    } else {
      const hashed = await bcrypt.hash(String(loginPassword), 12);
      user = await User.create({
        name: employee.name, email, password: hashed, role:"EMPLOYEE",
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
    await linked.save();
  }
  res.json({success:true,message:"Employee updated",data:employee});
});
