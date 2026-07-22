const { callClaude } = require("../../core/claudeClient");
const { withAgentLog } = require("../../core/logger");
const { prisma } = require("../../core/prisma");
const sheets = require("../../integrations/googleSheets.client");
const { sendTelegramMessage } = require("../../integrations/telegram.client");
const { resolveChatId } = require("../../core/staffDirectory");
const { QARZDORLIK_SYSTEM_PROMPT } = require("./qarzdorlik.prompt");
const { guardDebtMessage } = require("./qarzdorlik.guard");
const { calcStage } = require("./qarzdorlik.stage");
const { maskPhone } = require("../../core/maskPhone");

const TG_TOKEN_DEBTOR = process.env.TELEGRAM_BOT_TOKEN_QARZDORLIK;
const TG_TOKEN_MANAGER = process.env.TELEGRAM_BOT_TOKEN_TRENER;

/**
 * @param {object} opts
 * @param {boolean} [opts.dryRun=false] - true bo'lsa, xabar yubormaydi/Sheets yangilamaydi
 */
async function runQarzdorlik({ dryRun = false } = {}) {
  const allRows = await sheets.readDebtRows();
  const today = new Date();

  // Kod darajasida oldindan filtrlash — faqat diqqat talab qiladigan qatorlarni
  // Claude'ga yuboramiz (token tejash + aniqlik uchun).
  const attentionRows = allRows
    .map((row) => ({ ...row, _stage: calcStage(row, today) }))
    .filter((row) => row._stage !== "yoq");

  if (attentionRows.length === 0) {
    console.log("[Qarzdorlik] Bugun diqqat talab qiladigan mijoz yo'q.");
    return { actions: [] };
  }

  const input = { rows: attentionRows, today_date: today.toISOString().slice(0, 10) };

  return withAgentLog("Qarzdorlik_Agent", input, async () => {
    const { json } = await callClaude(
      QARZDORLIK_SYSTEM_PROMPT,
      JSON.stringify(input),
      { maxTokens: 2000 }
    );

    if (!json) throw new Error("Qarzdorlik: Claude'dan valid JSON kelmadi");

    for (const action of json.actions || []) {
      const guard = guardDebtMessage(action.message_sent || "");
      if (!guard.safe) {
        console.error(
          `[XAVFSIZLIK BLOKLANDI] mijoz_id=${action.mijoz_id}: ${guard.reason}`
        );
        continue; // Bu xabar yuborilmaydi, faqat log qoldiriladi
      }

      if (dryRun) continue;

      if (action.channel === "telegram_mijoz") {
        await sendTelegramMessage(TG_TOKEN_DEBTOR, action.recipient_phone, action.message_sent);
      } else if (action.channel === "telegram_menejer") {
        const chatId = await resolveChatId(action.manager_name);
        if (!chatId) {
          console.error(
            `[Qarzdorlik] Menejer "${action.manager_name}" StaffContact jadvalida topilmadi — xabar yuborilmadi.`
          );
          continue;
        }
        await sendTelegramMessage(TG_TOKEN_MANAGER, chatId, action.message_sent);
      }

      await prisma.debtorReminder.create({
        data: {
          mijozId: action.mijoz_id,
          stage: action.stage,
          channel: action.channel,
          messageSent: action.message_sent,
        },
      });

      if (action.row_index && action.sheet_update) {
        await sheets.updateReminderCount(action.row_index, {
          eslatmaSoni: action.sheet_update.eslatma_soni,
          oxirgiEslatmaSanasi: action.sheet_update.oxirgi_eslatma_sanasi,
        });
      }
    }

    // Log'da mijoz telefoni to'liq ko'rinmasin (qo'shimcha PII himoyasi)
    const maskedForLog = {
      ...json,
      actions: (json.actions || []).map((a) => ({
        ...a,
        recipient_phone: a.recipient_phone ? maskPhone(a.recipient_phone) : undefined,
      })),
    };
    return maskedForLog;
  });
}

module.exports = { runQarzdorlik };
