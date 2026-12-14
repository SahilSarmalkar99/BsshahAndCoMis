const express = require("express");
const { authenticate } = require("../../middleware/auth");
const controller = require("../controllers/reportController");
const router = express.Router();
router.use(authenticate);
router.get("/:reportKey/export", controller.exportReport);
router.get("/:reportKey", controller.getReport);
module.exports = router;
