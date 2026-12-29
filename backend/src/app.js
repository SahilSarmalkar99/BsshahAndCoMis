const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");
const masterRoutes = require("./master");
const authRoutes = require("./auth/authRoutes");
const transactionRoutes = require("./transactions");
const workflowRoutes = require("./transactions/routes/workflowRoutes");
const reportRoutes = require("./transactions/routes/reportRoutes");
const documentRoutes = require("./documents/documentRoutes");
const tallyRoutes = require("./tally");

const app = express();

app.use(helmet());
app.use(cors({
  origin: process.env.CLIENT_ORIGIN ? process.env.CLIENT_ORIGIN.split(",") : true
}));
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));
if (process.env.NODE_ENV !== "production") app.use(morgan("dev"));

app.get("/api/health", (req, res) => {
  res.json({ success: true, message: "MIS Master API is running" });
});

app.use("/api/auth", authRoutes);
app.use("/api/masters", masterRoutes);
app.use("/api/workflows", workflowRoutes);
app.use("/api/reports", reportRoutes);
app.use("/api/transactions", transactionRoutes);
app.use("/api/documents", documentRoutes);
app.use("/api/tally", tallyRoutes);

app.use((req, res) => {
  res.status(404).json({ success: false, message: "API route not found" });
});

app.use((err, req, res, next) => {
  console.error(err);

  if (err.name === "ValidationError") {
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      errors: Object.values(err.errors).map((item) => item.message)
    });
  }

  if (err.code === 11000) {
    return res.status(409).json({
      success: false,
      message: "Duplicate value",
      field: Object.keys(err.keyPattern || {})[0]
    });
  }

  if (err.name === "CastError") {
    return res.status(400).json({ success: false, message: "Invalid ID or field value" });
  }

  res.status(err.statusCode || 500).json({
    success: false,
    message: err.message || "Internal server error"
  });
});

module.exports = app;
