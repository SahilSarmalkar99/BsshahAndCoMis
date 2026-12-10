const Model = require("../models/subActivitySchema");
const createMasterController = require("./masterControllerFactory");

module.exports = createMasterController(Model, "SubActivity");
