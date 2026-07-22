const { callClaude } = require("../../core/claudeClient");
const { withAgentLog } = require("../../core/logger");
const { prisma } = require("../../core/prisma");
const { sendTelegramMessage } = require("../../integrations/telegram.client");
const { CEO_SYSTEM_PROMPT } = require("./ceo.prompt");

const TG_TOKEN = process.env.TELEGRAM_BOT_TOKEN_TRENER; // Mirabbosga shu bot orqali yuboriladi
const CEO_CHAT_ID = process.env.TELEGRAM_CHAT_ID_CEO_REPORT;

async function runCeo({ dryRun = false } = {}) {
  const since = new Date(Date.now() - 24 * 3600 * 1000);

  const input = {
    issues: await prisma.agentIssue.findMany({ where: { createdAt: { gte: since } } }),
    tasks: await prisma.agentTask.findMany({ where: { createdAt: { gte: since } } }),
    debtorReminders: await prisma.debtorReminder.findMany({ where: { sentAt: { gte: since } } }),
    // TODO: Rivojlantirish va Instagram DM Agent'ning kunlik xulosalari shu yerga qo'shiladi
  };

  return withAgentLog("CEO_Agent", input, async () => {
    const { raw } = await callClaude(CEO_SYSTEM_PROMPT, JSON.stringify(input), {
      maxTokens: 1200,
      expectJson: false, // CEO Agent tabiiy matn qaytaradi, JSON emas
    });

    if (!dryRun) {
      await prisma.dailyReport.create({ data: { reportText: raw } });
      await sendTelegramMessage(TG_TOKEN, CEO_CHAT_ID, raw);
    }

    return { reportText: raw };
  });
}

module.exports = { runCeo };
