const Model = require("../models/documentTypeSchema");
const createMasterController = require("./masterControllerFactory");

module.exports = createMasterController(Model, "DocumentType");
