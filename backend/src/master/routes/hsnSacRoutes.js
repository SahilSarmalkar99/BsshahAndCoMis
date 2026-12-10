const express = require("express");
const controller = require("../controllers/hsnSacController");

const router = express.Router();

router.get("/", controller.list);
router.post("/", controller.create);
router.post("/import", controller.upload.single("file"), controller.importFile);
router.get("/:id", controller.getById);
router.patch("/:id", controller.update);
router.delete("/:id", controller.archive);

module.exports = router;
