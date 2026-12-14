const express = require("express");
const transactionRoutes = require("./routes/transactionRoutes");
const controller = require("./controllers/transactionController");
const { authenticate, requirePermission } = require("../middleware/auth");
const router = express.Router();
router.get("/billing-narrations", authenticate, requirePermission("billing", "read"), controller.listBillingNarrations);
router.post("/billing-narrations", authenticate, requirePermission("billing", "create"), controller.createBillingNarration);
router.use("/:transactionType", transactionRoutes);
module.exports = router;
