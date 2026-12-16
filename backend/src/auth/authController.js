const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const Employee = require("../master/models/employeeSchema");
const { ALL_MODULES, ACTIONS } = require("../config/masterPermissions");

function publicUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    userCategory: user.userCategory || (user.role === "PARTNER" ? "PROFESSIONAL_TEAM" : "DEPARTMENT"),
    roles: Array.isArray(user.roles) && user.roles.length ? user.roles : (user.role === "PARTNER" ? ["PARTNER"] : user.role === "ADMIN" ? ["SYSTEM_ADMIN"] : []),
    employeeId: user.employeeId || null,
    permissions: user.role === "ADMIN"
      ? ALL_MODULES.map((m) => ({ module: m.key, actions: ACTIONS }))
      : user.role === "PARTNER"
        ? [
            ...(user.permissions || []).filter((item) => item.module !== "leave-approval"),
            { module: "leave-approval", actions: ["read", "update"] }
          ]
        : user.permissions,
    isActive: user.isActive
  };
}

exports.login = async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ success: false, message: "Email and password are required" });
  }

  const user = await User.findOne({ email: String(email).toLowerCase().trim() }).select("+password");
  if (!user || !user.isActive || !(await bcrypt.compare(password, user.password))) {
    return res.status(401).json({ success: false, message: "Invalid email or password" });
  }

  const token = jwt.sign(
    { sub: user._id.toString(), role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || "1d" }
  );

  res.json({ success: true, token, user: publicUser(user) });
};

exports.me = async (req, res) => {
  res.json({ success: true, user: publicUser(req.user) });
};

exports.listUsers = async (req, res) => {
  const users = await User.find().sort({ createdAt: -1 });
  res.json({ success: true, data: users.map(publicUser) });
};

exports.createUser = async (req, res) => {
  const { name, email, password, permissions = [], role = "EMPLOYEE", userCategory = "DEPARTMENT", roles = [], employeeId = null } = req.body;
  if (!name || !email || !password || String(password).length < 8) {
    return res.status(400).json({
      success: false,
      message: "Name, email and a password of at least 8 characters are required"
    });
  }

  if (!["EMPLOYEE", "PARTNER"].includes(role)) return res.status(400).json({ success: false, message: "Invalid account role" });
  const normalizedRoles = validateRoles(roles, userCategory);
  const normalizedPermissions = validatePermissions(permissions);
  if (employeeId && !await Employee.exists({ _id: employeeId })) {
    return res.status(400).json({ success: false, message: "Selected Employee master record was not found." });
  }
  const normalizedEmail = String(email).toLowerCase().trim();
  if (await User.exists({ email: normalizedEmail })) {
    return res.status(409).json({ success: false, message: "An account with this email address already exists." });
  }
  const hash = await bcrypt.hash(password, 12);
  const user = await User.create({
    name: String(name).trim(), email: normalizedEmail,
    password: hash, role: normalizedRoles.includes("PARTNER") ? "PARTNER" : "EMPLOYEE", userCategory: ["HR_ADMIN","PROFESSIONAL_TEAM","DEPARTMENT"].includes(userCategory) ? userCategory : "DEPARTMENT", roles: normalizedRoles, employeeId: employeeId || null, permissions: normalizedPermissions
  });
  res.status(201).json({ success: true, data: publicUser(user) });
};

exports.updatePermissions = async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) return res.status(404).json({ success: false, message: "Employee not found" });
  if (user.role === "ADMIN") {
    return res.status(400).json({ success: false, message: "Admin permissions cannot be restricted here" });
  }
  user.permissions = validatePermissions(req.body.permissions || []);
  await user.save();
  res.json({ success: true, data: publicUser(user) });
};

exports.updateEmployee = async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) return res.status(404).json({ success: false, message: "Employee not found" });
  if (user.role === "ADMIN") return res.status(400).json({ success: false, message: "Cannot edit an admin here" });

  if (req.body.name !== undefined) {
    const name = String(req.body.name).trim();
    if (!name) return res.status(400).json({ success: false, message: "Name cannot be empty." });
    user.name = name;
  }
  if (req.body.userCategory !== undefined) {
    if (!["HR_ADMIN","PROFESSIONAL_TEAM","DEPARTMENT"].includes(req.body.userCategory)) return res.status(400).json({success:false,message:"Invalid firm team."});
    user.userCategory = req.body.userCategory;
  }
  if (req.body.roles !== undefined) {
    user.roles = validateRoles(req.body.roles, req.body.userCategory || user.userCategory);
    user.role = user.roles.includes("PARTNER") ? "PARTNER" : "EMPLOYEE";
  } else if (req.body.userCategory !== undefined) {
    user.roles = validateRoles(user.roles || [], user.userCategory);
    user.role = user.roles.includes("PARTNER") ? "PARTNER" : "EMPLOYEE";
  }
  if (req.body.email !== undefined) {
    const email = String(req.body.email).toLowerCase().trim();
    if (!email) return res.status(400).json({ success: false, message: "Email cannot be empty." });
    const duplicate = await User.exists({ email, _id: { $ne: user._id } });
    if (duplicate) return res.status(409).json({ success: false, message: "Another account already uses this email address." });
    user.email = email;
  }
  if (req.body.employeeId !== undefined) {
    if (req.body.employeeId && !await Employee.exists({ _id: req.body.employeeId })) {
      return res.status(400).json({ success: false, message: "Selected Employee master record was not found." });
    }
    user.employeeId = req.body.employeeId || null;
  }
  if (req.body.isActive !== undefined) user.isActive = Boolean(req.body.isActive);
  if (req.body.password) {
    if (String(req.body.password).length < 8) {
      return res.status(400).json({ success: false, message: "Password must be at least 8 characters" });
    }
    user.password = await bcrypt.hash(req.body.password, 12);
  }
  await user.save();
  res.json({ success: true, data: publicUser(user) });
};

const ROLE_OPTIONS = {
  PROFESSIONAL_TEAM: ["PARTNER", "MANAGER", "SENIOR_MANAGER", "ASSISTANT_MANAGER", "EXECUTIVE", "ARTICLE_ASSISTANT"],
  HR_ADMIN: ["HR_MANAGER", "HR_EXECUTIVE", "HR_ASSISTANT", "ADMIN_EXECUTIVE"],
  DEPARTMENT: ["DEPARTMENT_MANAGER", "TEAM_LEAD", "EXECUTIVE", "STAFF"]
};
function validateRoles(roles, category) {
  if (!Array.isArray(roles)) {
    const error = new Error("Roles must be an array");
    error.statusCode = 400;
    throw error;
  }
  const allowed = new Set(ROLE_OPTIONS[category] || ROLE_OPTIONS.DEPARTMENT);
  const normalized = [...new Set(roles.map(value => String(value).trim().toUpperCase()).filter(Boolean))];
  const invalid = normalized.find(value => !allowed.has(value));
  if (invalid) {
    const error = new Error(`Role ${invalid} is not valid for ${category}`);
    error.statusCode = 400;
    throw error;
  }
  return normalized;
}

function validatePermissions(permissions) {
  if (!Array.isArray(permissions)) {
    const error = new Error("Permissions must be an array");
    error.statusCode = 400;
    throw error;
  }
  const allowedModules = new Set(ALL_MODULES.map((m) => m.key));
  const result = [];
  for (const item of permissions) {
    if (!allowedModules.has(item.module)) {
      const error = new Error(`Unknown module: ${item.module}`);
      error.statusCode = 400;
      throw error;
    }
    const actions = [...new Set((item.actions || []).filter((a) => ACTIONS.includes(a)))];
    if (actions.length) result.push({ module: item.module, actions });
  }
  return result;
}

exports.permissionCatalog = async (req, res) => {
  res.json({ success: true, modules: ALL_MODULES, actions: ACTIONS });
};


exports.listAssignmentResponsibles = async (req, res) => {
  const users = await User.find({
    isActive: true,
    $or: [
      { roles: { $in: ["PARTNER", "MANAGER"] } },
      { role: "PARTNER", roles: { $in: [[], null] } }
    ]
  }).select("name email role userCategory roles").sort({ name: 1 });

  const data = users.map((user) => ({
    id: user._id,
    name: user.name,
    email: user.email,
    roles: Array.isArray(user.roles) && user.roles.length
      ? user.roles
      : (user.role === "PARTNER" ? ["PARTNER"] : [])
  })).filter((user) => user.roles.includes("PARTNER") || user.roles.includes("MANAGER"));

  res.json({ success: true, data });
};

exports.listPartners = async (req, res) => {
  const User = require("../models/User");
const Employee = require("../master/models/employeeSchema");
  const partners = await User.find({ $or:[{roles:"PARTNER"},{userCategory:"PROFESSIONAL_TEAM",role:"PARTNER"},{userCategory:{$exists:false},role:"PARTNER"}], isActive: true }).select("name email").sort({ name: 1 });
  res.json({ success: true, data: partners });
};


// Delete only the authentication account. Employee master data and all MIS
// transactions remain intact so historical records are never cascade-deleted.
exports.removeEmployeeAccount = async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) {
    return res.status(404).json({ success: false, message: "Employee login account not found." });
  }

  if (user.role === "ADMIN") {
    return res.status(400).json({
      success: false,
      message: "System Admin accounts are protected and cannot be deleted here."
    });
  }

  await User.deleteOne({ _id: user._id });

  return res.json({
    success: true,
    message: "Login account deleted. Employee master data and existing MIS records were preserved.",
    data: {
      deletedUserId: user._id,
      employeeId: user.employeeId || null,
      preservedEmployeeMaster: Boolean(user.employeeId),
      preservedMisHistory: true
    }
  });
};
