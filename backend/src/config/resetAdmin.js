
require("dotenv").config();

const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const User = require("../models/User");

async function resetAdmin() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);

    const email = process.env.ADMIN_EMAIL.toLowerCase().trim();
    const password = process.env.ADMIN_PASSWORD;

    if (!email || !password || password.length < 8) {
      throw new Error("Check ADMIN_EMAIL and ADMIN_PASSWORD in .env");
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    await User.findOneAndUpdate(
      { email },
      {
        $set: {
          name: process.env.ADMIN_NAME || "System Administrator",
          email,
          password: hashedPassword,
          role: "ADMIN",
          isActive: true,
          permissions: []
        }
      },
      { upsert: true, new: true, runValidators: true }
    );

    console.log("Admin account reset successfully.");
    console.log("Admin email:", email);
  } catch (error) {
    console.error("Admin reset failed:", error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

resetAdmin();
