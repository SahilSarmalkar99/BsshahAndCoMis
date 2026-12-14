const express = require("express");
const controller = require("../controllers/employeeController");
const multer = require("multer");
const upload = multer({ storage:multer.memoryStorage(), limits:{fileSize:10*1024*1024} });

const router = express.Router();

router.get("/", controller.list);
router.post("/import", upload.single("file"), controller.importEmployees);
router.post("/", controller.create);
router.get("/:id", controller.getById);
router.patch("/:id", controller.update);
router.delete("/:id", controller.archive);

module.exports = router;
