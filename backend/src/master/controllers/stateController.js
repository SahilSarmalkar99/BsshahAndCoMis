const Model = require("../models/stateSchema");
const createMasterController = require("./masterControllerFactory");

module.exports = createMasterController(Model, "State");
