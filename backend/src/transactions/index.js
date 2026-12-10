const express = require("express");
const transactionRoutes = require("./routes/transactionRoutes");
const router = express.Router();
router.use("/:transactionType", transactionRoutes);
module.exports = router;
