const Model = require("../models/departmentSchema");
const createMasterController = require("./masterControllerFactory");

module.exports = createMasterController(Model, "Department");
