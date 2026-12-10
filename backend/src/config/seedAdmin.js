const bcrypt = require("bcryptjs");
const User = require("../models/User");

async function seedAdmin() {
  const email = String(process.env.ADMIN_EMAIL || "").toLowerCase().trim();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) {
    console.warn("ADMIN_EMAIL / ADMIN_PASSWORD not set; no bootstrap admin was created.");
    return;
  }

  const existing = await User.findOne({ email });
  if (existing) {
    if (existing.role !== "ADMIN") {
      existing.role = "ADMIN";
      existing.permissions = [];
      await existing.save();
    }
    return;
  }

  const hash = await bcrypt.hash(password, 12);
  await User.create({
    name: process.env.ADMIN_NAME || "System Administrator",
    email,
    password: hash,
    role: "ADMIN",
    permissions: []
  });
  console.log(`Bootstrap administrator created: ${email}`);
}

module.exports = seedAdmin;
