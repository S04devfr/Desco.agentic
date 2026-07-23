const cron = require("node-cron");
const { runQarzdorlik } = require("./qarzdorlik.service");
const { sendCeoQarzdorlikPrompt } = require("../../integrations/telegramBot.service");

/** Har kuni ertalab soat 09:30 da ishga tushadi */
function scheduleQarzdorlik() {
  cron.schedule("30 9 * * *", async () => {
    console.log("[Qarzdorlik] ishga tushdi:", new Date().toISOString());
    try {
      const result = await runQarzdorlik();
      if (result.pendingReminders && result.pendingReminders.length > 0) {
        await sendCeoQarzdorlikPrompt(result.pendingReminders, result.summary);
      }
    } catch (err) {
      console.error("[Qarzdorlik cron xato]", err.message);
    }
  });
}

module.exports = { scheduleQarzdorlik };
