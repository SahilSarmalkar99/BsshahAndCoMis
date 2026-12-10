const Model = require("../models/currencySchema");
const createMasterController = require("./masterControllerFactory");

module.exports = createMasterController(Model, "Currency");
