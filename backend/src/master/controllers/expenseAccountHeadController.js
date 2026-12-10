const Model = require("../models/expenseAccountHeadSchema");
const createMasterController = require("./masterControllerFactory");

module.exports = createMasterController(Model, "ExpenseAccountHead");
