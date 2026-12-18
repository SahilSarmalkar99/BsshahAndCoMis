const express = require("express");
const controller = require("../controllers/workflowController");
const { authenticate, requirePermission } = require("../../middleware/auth");
const asyncHandler = require("../../utils/asyncHandler");
const router = express.Router();
router.use(authenticate);
router.get("/assignment-approvals", requirePermission("assignment-approval","read"), asyncHandler(controller.assignmentApprovalList));
router.post("/assignments/:id/review", requirePermission("assignment-approval","update"), asyncHandler(controller.reviewAssignment));
router.get("/approved-assignments", requirePermission("assignment-allotment","read"), asyncHandler(controller.approvedAssignments));
router.post("/assignments/:id/allot", requirePermission("assignment-allotment","update"), asyncHandler(controller.allotAssignment));
router.get("/my-employee", asyncHandler(controller.myEmployee));
router.get("/daily-time-sheet-options", requirePermission("daily-time-sheet","read"), asyncHandler(controller.dailyTimeSheetOptions));
router.post("/previous-time-sheet-requests", requirePermission("daily-time-sheet","create"), asyncHandler(controller.createPreviousTimeSheetRequest));
router.get("/previous-time-sheet-requests", asyncHandler(controller.listPreviousTimeSheetRequests));
router.post("/previous-time-sheet-requests/:id/review", asyncHandler(controller.reviewPreviousTimeSheetRequest));
router.get("/daily-time-sheets", (req,res,next)=>requirePermission(req.query.view === "approvals" ? "daily-overtime-approval" : "daily-time-sheet","read")(req,res,next), asyncHandler(controller.listDailyTimeSheets));
router.post("/daily-time-sheets", requirePermission("daily-time-sheet","create"), asyncHandler(controller.createDailyTimeSheet));
router.put("/daily-time-sheets/:id", requirePermission("daily-time-sheet","update"), asyncHandler(controller.updateDailyTimeSheet));
router.post("/daily-time-sheets/:id/review", requirePermission("daily-overtime-approval","update"), asyncHandler(controller.reviewDailyTimeSheet));
router.get("/daily-planning", requirePermission("daily-time-sheet","read"), asyncHandler(controller.listPlanning));
router.post("/daily-planning", requirePermission("daily-time-sheet","create"), asyncHandler(controller.createPlanning));
router.get("/daily-planning/present-count", requirePermission("daily-time-sheet","read"), asyncHandler(controller.presentCount));
router.get("/overtime-requests", asyncHandler(controller.listOvertime));
router.post("/overtime-requests", asyncHandler(controller.createOvertime));
router.post("/overtime-requests/:id/review", requirePermission("daily-overtime-approval","update"), asyncHandler(controller.reviewOvertime));
router.get("/leave-applications", (req,res,next)=>{
  const canReview = req.user.role !== "EMPLOYEE" || (req.user.permissions || []).some(
    (item) => item.module === "leave-approval" && item.actions.includes("update")
  );
  if (canReview) return next();
  return requirePermission("leave-application", "read")(req,res,next);
}, asyncHandler(controller.listLeaves));
router.post("/leave-applications", requirePermission("leave-application","create"), asyncHandler(controller.createLeave));
router.post("/leave-applications/:id/review", requirePermission("leave-approval","update"), asyncHandler(controller.reviewLeave));
module.exports = router;
