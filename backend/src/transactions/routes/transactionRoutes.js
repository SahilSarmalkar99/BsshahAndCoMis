const express = require("express");
const controller = require("../controllers/transactionController");
const { authenticate, requirePermission } = require("../../middleware/auth");
const router = express.Router({ mergeParams: true });

router.use(authenticate);
router.use((req, res, next) => {
  const action = req.path === "/next-number" ? "create" : req.method === "GET" ? "read"
    : req.method === "POST" ? "create"
    : ["PATCH", "PUT"].includes(req.method) ? "update"
    : req.method === "DELETE" ? "delete" : null;
  if (!action) return res.status(405).json({ success: false, message: "Method not allowed" });
  return requirePermission(req.params.transactionType, action)(req, res, next);
});
router.get("/billing-sources", requirePermission("billing", "read"), controller.billingSources);
router.get("/next-number", controller.nextAssignmentNumber);
router.get("/", controller.list);
router.post("/", controller.create);
router.patch("/:id", controller.update);
router.patch("/:id/billing-entity", requirePermission("billing", "update"), controller.changeBillingEntity);
router.patch("/:id/cancel-bill", requirePermission("billing", "update"), controller.cancelBilling);
router.patch("/:id/review-expense-voucher", requirePermission("expense-voucher-approval", "update"), controller.reviewExpenseVoucher);
router.delete("/:id", controller.archive);

module.exports = router;
