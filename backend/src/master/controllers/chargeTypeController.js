const Model = require("../models/chargeTypeSchema");
const createMasterController = require("./masterControllerFactory");

module.exports = createMasterController(Model, "ChargeType");
