const express = require("express");
const asyncHandler = require("../utils/asyncHandler");
const controller = require("./authController");
const { authenticate, requireAdmin } = require("../middleware/auth");

const router = express.Router();

router.post("/login", asyncHandler(controller.login));
router.get("/me", authenticate, asyncHandler(controller.me));
router.get("/partners", authenticate, asyncHandler(controller.listPartners));
router.get("/assignment-responsibles", authenticate, asyncHandler(controller.listAssignmentResponsibles));
router.get("/permissions/catalog", authenticate, requireAdmin, asyncHandler(controller.permissionCatalog));
router.get("/users", authenticate, requireAdmin, asyncHandler(controller.listUsers));
router.post("/users", authenticate, requireAdmin, asyncHandler(controller.createUser));
router.patch("/users/:id/permissions", authenticate, requireAdmin, asyncHandler(controller.updatePermissions));
router.patch("/users/:id", authenticate, requireAdmin, asyncHandler(controller.updateEmployee));
router.delete("/users/:id", authenticate, requireAdmin, asyncHandler(controller.removeEmployeeAccount));

module.exports = router;
