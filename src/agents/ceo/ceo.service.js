const { callClaude } = require("../../core/claudeClient");
const { withAgentLog } = require("../../core/logger");
const { prisma } = require("../../core/prisma");
const { sendTelegramMessage } = require("../../integrations/telegram.client");
const { CEO_SYSTEM_PROMPT } = require("./ceo.prompt");

const TG_TOKEN = process.env.TELEGRAM_BOT_TOKEN_TRENER; // Mirabbosga shu bot orqali yuboriladi
const CEO_CHAT_ID = process.env.TELEGRAM_CHAT_ID_CEO_REPORT;

async function runCeo({ dryRun = false } = {}) {
  const since = new Date(Date.now() - 24 * 3600 * 1000);

  const activeConvos = await prisma.conversation.findMany({
    where: { updatedAt: { gte: since } }
  });

  const descoPremiumConvosCount = activeConvos.filter(c => c.page === "desco_premium").length;
  const theChoyConvosCount = activeConvos.filter(c => c.page === "the_choy").length;

  const dmLogs = await prisma.agentLog.findMany({
    where: {
      agentName: "Instagram_DM_Agent",
      createdAt: { gte: since }
    }
  });

  const leadsGeneratedCount = dmLogs.filter(log => log.output?.lead_detected).length;

  const lastRivojlantirishLog = await prisma.agentLog.findFirst({
    where: { agentName: "Rivojlantirish_Agent", status: "success" },
    orderBy: { createdAt: "desc" }
  });

  const recentOpportunities = lastRivojlantirishLog ? lastRivojlantirishLog.output?.opportunities : [];

  const input = {
    issues: await prisma.agentIssue.findMany({ where: { createdAt: { gte: since } } }),
    tasks: await prisma.agentTask.findMany({ where: { createdAt: { gte: since } } }),
    debtorReminders: await prisma.debtorReminder.findMany({ where: { sentAt: { gte: since } } }),
    instagram_statistics: {
      desco_premium_dms: descoPremiumConvosCount,
      the_choy_dms: theChoyConvosCount,
      leads_generated: leadsGeneratedCount
    },
    recent_opportunities: recentOpportunities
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
