const cron = require("node-cron");
const { runQarzdorlik } = require("./qarzdorlik.service");

/** Har kuni ertalab soat 09:30 da ishga tushadi */
function scheduleQarzdorlik() {
  cron.schedule("30 9 * * *", async () => {
    console.log("[Qarzdorlik] ishga tushdi:", new Date().toISOString());
    try {
      await runQarzdorlik();
    } catch (err) {
      console.error("[Qarzdorlik cron xato]", err.message);
    }
  });
}

module.exports = { scheduleQarzdorlik };
