/**
 * Telegram xabar yuborish uchun yengil wrapper (Bot API, HTTP orqali —
 * node-telegram-bot-api polling shart emas, bizga faqat sendMessage kerak).
 */

async function sendTelegramMessage(botToken, chatIdOrUsername, text) {
  const { updateAgentAction } = require("../core/logger");
  updateAgentAction("💬 Telegram yubormoqda");
  if (!botToken) {
    console.log("[MOCK Telegram] Bot token yo'q. Yuborilishi kerak edi:", {
      to: chatIdOrUsername,
      text,
    });
    return { ok: true, mocked: true };
  }
  const url = `https://api.telegram.org/bot${botToken}/sendMessage`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatIdOrUsername,
      text,
      parse_mode: "HTML",
    }),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Telegram xabar yuborishda xato: ${res.status} ${body}`);
  }
  return res.json();
}

module.exports = { sendTelegramMessage };
