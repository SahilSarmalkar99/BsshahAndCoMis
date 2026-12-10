const Model = require("../models/designationSchema");
const createMasterController = require("./masterControllerFactory");

module.exports = createMasterController(Model, "Designation");
