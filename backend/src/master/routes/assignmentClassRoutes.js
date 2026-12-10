const express = require("express");
const controller = require("../controllers/assignmentClassController");

const router = express.Router();

router.get("/", controller.list);
router.post("/", controller.create);
router.get("/:id", controller.getById);
router.patch("/:id", controller.update);
router.delete("/:id", controller.archive);

module.exports = router;
