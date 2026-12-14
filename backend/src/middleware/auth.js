const jwt = require("jsonwebtoken");
const User = require("../models/User");

async function authenticate(req, res, next) {
  try {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : null;
    if (!token) return res.status(401).json({ success: false, message: "Authentication required" });

    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(payload.sub);
    if (!user || !user.isActive) {
      return res.status(401).json({ success: false, message: "Account is unavailable" });
    }
    req.user = user;
    next();
  } catch (error) {
    return res.status(401).json({ success: false, message: "Invalid or expired session" });
  }
}

function requireAdmin(req, res, next) {
  if (req.user?.role !== "ADMIN") {
    return res.status(403).json({ success: false, message: "Administrator access required" });
  }
  next();
}

function requirePermission(moduleKey, action) {
  return (req, res, next) => {
    if (req.user?.role === "ADMIN") return next();
    // Professional Team (Partner role) handles overtime requests and shared leave approvals.
    if (req.user?.role === "PARTNER" &&
        ((moduleKey === "leave-approval" && ["read", "update"].includes(action)) ||
         (moduleKey === "daily-overtime-approval" && ["read", "update"].includes(action)))) return next();
    const permission = req.user?.permissions?.find((item) => item.module === moduleKey);
    if (!permission || !permission.actions.includes(action)) {
      return res.status(403).json({
        success: false,
        message: `You do not have ${action} access to ${moduleKey}`
      });
    }
    next();
  };
}

module.exports = { authenticate, requireAdmin, requirePermission };
