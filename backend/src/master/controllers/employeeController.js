const Model = require("../models/employeeSchema");
const createMasterController = require("./masterControllerFactory");

module.exports = createMasterController(Model, "Employee");
