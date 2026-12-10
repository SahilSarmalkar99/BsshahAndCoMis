const Model = require("../models/clientSchema");
const createMasterController = require("./masterControllerFactory");

module.exports = createMasterController(Model, "Client");
