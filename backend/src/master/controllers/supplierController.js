const Model = require("../models/supplierSchema");
const createMasterController = require("./masterControllerFactory");

module.exports = createMasterController(Model, "Supplier");
