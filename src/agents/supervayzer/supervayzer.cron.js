const cron = require("node-cron");
const { runSupervayzer } = require("./supervayzer.service");
const { runTrener } = require("../trener/trener.service");

// Har 4 soatda ishga tushadi (cron: 0 */4 * * *)
function scheduleSupervayzer() {
  cron.schedule("0 */4 * * *", async () => {
    console.log("[Supervayzer] ishga tushdi:", new Date().toISOString());
    try {
      await runSupervayzer();
    } catch (err) {
      console.error("[Supervayzer cron xato]", err.message);
    }
    try {
      // Supervayzer tugagach (yoki xato bergan taqdirda ham), Trener'ni ishga tushiramiz
      await runTrener();
    } catch (err) {
      console.error("[Trener cron xato]", err.message);
    }
  });
}

module.exports = { scheduleSupervayzer };
