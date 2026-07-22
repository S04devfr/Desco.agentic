const cron = require("node-cron");
const { runRivojlantirish } = require("./rivojlantirish.service");

/** Har dushanba ertalab soat 08:00 da */
function scheduleRivojlantirish() {
  cron.schedule("0 8 * * 1", async () => {
    console.log("[Rivojlantirish] ishga tushdi:", new Date().toISOString());
    try {
      await runRivojlantirish();
    } catch (err) {
      console.error("[Rivojlantirish cron xato]", err.message);
    }
  });
}

module.exports = { scheduleRivojlantirish };
