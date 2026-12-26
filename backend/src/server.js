require("dotenv").config();
const app = require("./app");
const connectDB = require("./config/db");
const seedAdmin = require("./config/seedAdmin");
const seedAssignmentClasses = require("./config/seedAssignmentClasses");
const { startTallyScheduler } = require("./tally/tallyScheduler");

const PORT = process.env.PORT || 5000;

(async () => {
  try {
    await connectDB();
    await seedAdmin();
    await seedAssignmentClasses();
    startTallyScheduler();
    app.listen(PORT, () => console.log(`MIS Master API running on port ${PORT}`));
  } catch (error) {
    console.error("Server startup failed:", error.message);
    process.exit(1);
  }
})();
