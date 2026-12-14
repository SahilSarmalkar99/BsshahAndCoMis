const asyncHandler = require("../../utils/asyncHandler");
const User = require("../../models/User");
const { permanentlyDeleteEmployee, permanentlyDeleteClient } = require("../../utils/permanentDelete");

const populateMap = {
  Client: ["clientType", "state"],
  SubActivity: ["activity", "sacCode"],
  Designation: ["department"],
  Employee: ["designation", "department"],
  Supplier: ["state", "expenseAccountHead"]
};

function createMasterController(Model, modelName) {
  const populate = populateMap[modelName] || [];

  return {
    list: asyncHandler(async (req, res) => {
      const { search = "", status = "ACTIVE", page = 1, limit = 50, ...filters } = req.query;
      const query = {};
      if (status !== "ALL" && Model.schema.path("status")) query.status = status;

      for (const [key, value] of Object.entries(filters)) {
        if (Model.schema.path(key)) query[key] = value;
      }

      if (search) {
        const searchable = ["name", "code", "employeeCode", "supplierCode", "gstNo"];
        const fields = searchable.filter((field) => Model.schema.path(field));
        if (fields.length) {
          query.$or = fields.map((field) => ({
            [field]: { $regex: search, $options: "i" }
          }));
        }
      }

      const pageNumber = Math.max(parseInt(page, 10) || 1, 1);
      const pageSize = Math.min(Math.max(parseInt(limit, 10) || 50, 1), 200);
      let cursor = Model.find(query).sort({ createdAt: -1 })
        .skip((pageNumber - 1) * pageSize).limit(pageSize);
      if (modelName === "Employee" && req.user?.role === "ADMIN") cursor = cursor.select("+bankAccountNo");
      populate.forEach((path) => { cursor = cursor.populate(path); });

      const [data, total] = await Promise.all([cursor, Model.countDocuments(query)]);
      res.json({
        success: true,
        data,
        pagination: { page: pageNumber, limit: pageSize, total, pages: Math.ceil(total / pageSize) }
      });
    }),

    getById: asyncHandler(async (req, res) => {
      let cursor = Model.findById(req.params.id);
      if (modelName === "Employee" && req.user?.role === "ADMIN") cursor = cursor.select("+bankAccountNo");
      populate.forEach((path) => { cursor = cursor.populate(path); });
      const data = await cursor;
      if (!data) return res.status(404).json({ success: false, message: `${modelName} not found` });
      res.json({ success: true, data });
    }),

    create: asyncHandler(async (req, res) => {
      const data = await Model.create(req.body);
      res.status(201).json({ success: true, message: `${modelName} created`, data });
    }),

    update: asyncHandler(async (req, res) => {
      const data = await Model.findByIdAndUpdate(
        req.params.id, { $set: req.body }, { new: true, runValidators: true }
      );
      if (!data) return res.status(404).json({ success: false, message: `${modelName} not found` });
      res.json({ success: true, message: `${modelName} updated`, data });
    }),

    archive: asyncHandler(async (req, res) => {
      if (modelName === "Employee") {
        const result = await permanentlyDeleteEmployee(req.params.id);
        if (!result.employeeDeleted) return res.status(404).json({ success: false, message: "Employee not found" });
        return res.json({ success: true, message: "Employee, linked login and associated MIS records permanently deleted.", data: result });
      }
      if (modelName === "Client") {
        const result = await permanentlyDeleteClient(req.params.id);
        if (!result) return res.status(404).json({ success: false, message: "Client not found" });
        return res.json({ success: true, message: "Client and associated assignments, bills, vouchers and time-sheet records permanently deleted.", data: result });
      }
      if (!Model.schema.path("status")) return res.status(400).json({ success: false, message: "This master has no status field" });
      const data = await Model.findByIdAndUpdate(req.params.id, { $set: { status: "INACTIVE" } }, { new: true, runValidators: true });
      if (!data) return res.status(404).json({ success: false, message: `${modelName} not found` });
      res.json({ success: true, message: `${modelName} deactivated`, data });
    })
  };
}

module.exports = createMasterController;
