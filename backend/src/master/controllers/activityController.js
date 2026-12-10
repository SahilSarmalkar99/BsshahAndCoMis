const Model = require("../models/activitySchema");
const createMasterController = require("./masterControllerFactory");

module.exports = createMasterController(Model, "Activity");
