const express = require("express");
const { authenticate, requirePermission } = require("../middleware/auth");
const router = express.Router();

router.use(authenticate);

const routeMap = [
  ["client-types", "clientTypeRoutes"],
  ["clients", "clientRoutes"],
  ["activities", "activityRoutes"],
  ["sub-activities", "subActivityRoutes"],
  ["assignment-classes", "assignmentClassRoutes"],
  ["hsn-sac", "hsnSacRoutes"],
  ["departments", "departmentRoutes"],
  ["designations", "designationRoutes"],
  ["employees", "employeeRoutes"],
  ["document-types", "documentTypeRoutes"],
  ["expense-account-heads", "expenseAccountHeadRoutes"],
  ["suppliers", "supplierRoutes"],
  ["charge-types", "chargeTypeRoutes"],
  ["states", "stateRoutes"],
  ["currencies", "currencyRoutes"]
];

for (const [path, routeFile] of routeMap) {
  const subRouter = require(`./routes/${routeFile}`);
  const guarded = express.Router();
  guarded.use((req, res, next) => {
    const action = req.method === "GET" ? "read"
      : req.method === "POST" ? "create"
      : ["PATCH", "PUT"].includes(req.method) ? "update"
      : req.method === "DELETE" ? "delete" : null;
    if (!action) return res.status(405).json({ success: false, message: "Method not allowed" });
    if (["clients", "employees"].includes(path) && action === "delete" && req.user?.role !== "ADMIN") {
      return res.status(403).json({ success: false, message: "Only the System Admin can remove clients or employees." });
    }
    if (path === "employees" && action !== "read" && req.user?.role !== "ADMIN") {
      return res.status(403).json({ success: false, message: "Only administrators can manage employee master details." });
    }
    return requirePermission(path, action)(req, res, next);
  });
  guarded.use(subRouter);
  router.use(`/${path}`, guarded);
}

module.exports = router;
