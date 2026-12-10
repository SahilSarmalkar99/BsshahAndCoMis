const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { MASTER_MODULES, ACTIONS } = require("../config/masterPermissions");

function publicUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    permissions: user.role === "ADMIN"
      ? MASTER_MODULES.map((m) => ({ module: m.key, actions: ACTIONS }))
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
  const { name, email, password, permissions = [] } = req.body;
  if (!name || !email || !password || String(password).length < 8) {
    return res.status(400).json({
      success: false,
      message: "Name, email and a password of at least 8 characters are required"
    });
  }

  const normalizedPermissions = validatePermissions(permissions);
  const hash = await bcrypt.hash(password, 12);
  const user = await User.create({
    name, email: String(email).toLowerCase().trim(),
    password: hash, role: "EMPLOYEE", permissions: normalizedPermissions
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

  if (req.body.name !== undefined) user.name = req.body.name;
  if (req.body.email !== undefined) user.email = String(req.body.email).toLowerCase().trim();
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

function validatePermissions(permissions) {
  if (!Array.isArray(permissions)) {
    const error = new Error("Permissions must be an array");
    error.statusCode = 400;
    throw error;
  }
  const allowedModules = new Set(MASTER_MODULES.map((m) => m.key));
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
  res.json({ success: true, modules: MASTER_MODULES, actions: ACTIONS });
};
