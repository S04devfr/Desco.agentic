const cron = require("node-cron");
const { runCeo } = require("./ceo.service");

/** Har kuni soat 09:00 da */
function scheduleCeo() {
  cron.schedule("0 9 * * *", async () => {
    console.log("[CEO] ishga tushdi:", new Date().toISOString());
    try {
      await runCeo();
    } catch (err) {
      console.error("[CEO cron xato]", err.message);
    }
  });
}

module.exports = { scheduleCeo };
