const Model = require("../models/assignmentClassSchema");
const createMasterController = require("./masterControllerFactory");

module.exports = createMasterController(Model, "AssignmentClass");
