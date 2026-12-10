const AssignmentClass = require("../master/models/assignmentClassSchema");

const defaults = [
  { name: "Client Chargeable Assessment", code: "CCA", category: "CLIENT_CHARGEABLE_ASSESSMENT" },
  { name: "FOC (Free of Cost)", code: "FOC", category: "FOC" },
  { name: "Not Chargeable - Creation Assessment", code: "NCCA", category: "NON_CHARGEABLE_CREATION_ASSESSMENT" },
  { name: "Not Chargeable - Maintenance Assessment", code: "NCMA", category: "NON_CHARGEABLE_MAINTENANCE_ASSESSMENT" }
];

module.exports = async function seedAssignmentClasses() {
  for (const item of defaults) {
    await AssignmentClass.updateOne({ code: item.code }, { $setOnInsert: item }, { upsert: true });
  }
};
