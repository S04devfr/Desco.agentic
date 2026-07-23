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
 * @param {string} [opts.tone="neytral"] - xabarning ohangi: qatiy | muloyim | neytral
 */
async function runQarzdorlik({ dryRun = false, tone = "neytral" } = {}) {
  const allRows = await sheets.readDebtRows();
  const today = new Date();

  // Jadval ustunlarini buzmaslik va eslatmalar sonini to'g'ri kuzatish uchun,
  // eslatmalar loglarini bevosita ma'lumotlar bazasidan (Prisma) yuklaymiz.
  const rowsWithDbLogs = [];
  for (const row of allRows) {
    if (!row.mijozId || !row.ism) continue;

    const eslatmaSoni = await prisma.debtorReminder.count({
      where: { mijozId: row.mijozId }
    });

    const lastReminder = await prisma.debtorReminder.findFirst({
      where: { mijozId: row.mijozId },
      orderBy: { sentAt: "desc" }
    });
    const oxirgiEslatmaSanasi = lastReminder ? lastReminder.sentAt.toISOString().slice(0, 10) : "";

    rowsWithDbLogs.push({
      ...row,
      eslatmaSoni: String(eslatmaSoni),
      oxirgiEslatmaSanasi
    });
  }

  // Kod darajasida oldindan filtrlash — faqat diqqat talab qiladigan qatorlarni
  // Claude'ga yuboramiz (token tejash + aniqlik uchun).
  const attentionRows = rowsWithDbLogs
    .map((row) => ({ ...row, _stage: calcStage(row, today) }))
    .filter((row) => row._stage !== "yoq");

  if (attentionRows.length === 0) {
    console.log("[Qarzdorlik] Bugun diqqat talab qiladigan mijoz yo'q.");
    return { actions: [] };
  }

  const input = {
    rows: attentionRows,
    today_date: today.toISOString().slice(0, 10),
    requested_tone: tone
  };

  return withAgentLog("Qarzdorlik_Agent", input, async () => {
    const { json } = await callClaude(
      QARZDORLIK_SYSTEM_PROMPT,
      JSON.stringify(input),
      { maxTokens: 2000 }
    );

    if (!json) throw new Error("Qarzdorlik: Claude'dan valid JSON kelmadi");

    const pendingReminders = [];

    for (const action of json.actions || []) {
      const guard = guardDebtMessage(action.message_sent || "");
      if (!guard.safe) {
        console.error(
          `[XAVFSIZLIK BLOKLANDI] mijoz_id=${action.mijoz_id}: ${guard.reason}`
        );
        continue; // Bu xabar yuborilmaydi, faqat log qoldiriladi
      }

      if (dryRun) continue;

      const matchingRow = attentionRows.find(r => r.mijozId === action.mijoz_id);
      const clientName = matchingRow ? matchingRow.ism : "";
      const clientPhone = matchingRow ? matchingRow.telefon : (action.recipient_phone || "");
      const amount = matchingRow ? matchingRow.jamiSumma : "";

      const reminder = await prisma.debtorReminder.create({
        data: {
          mijozId: action.mijoz_id,
          stage: action.stage,
          channel: action.channel,
          messageSent: action.message_sent,
          status: "PENDING",
          managerName: action.manager_name || (matchingRow ? matchingRow.masulMenejer : ""),
          clientPhone,
          clientName,
          amount,
        },
      });

      pendingReminders.push(reminder);
    }

    return {
      summary: json.summary || `Bugun ${pendingReminders.length} ta eslatma yuborilishi kutilmoqda.`,
      pendingReminders
    };
  });
}

module.exports = { runQarzdorlik };
