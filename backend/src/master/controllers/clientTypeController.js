const Model = require("../models/clientTypeSchema");
const createMasterController = require("./masterControllerFactory");

module.exports = createMasterController(Model, "ClientType");
