const { callClaude } = require("../../core/claudeClient");
const { withAgentLog } = require("../../core/logger");
const { prisma } = require("../../core/prisma");
const descoCrm = require("../../integrations/descoCrm.client");
const { SUPERVAYZER_SYSTEM_PROMPT } = require("./supervayzer.prompt");

const { sendTelegramMessage } = require("../../integrations/telegram.client");
const TG_TOKEN = process.env.TELEGRAM_BOT_TOKEN_TRENER || process.env.TELEGRAM_BOT_TOKEN_QARZDORLIK;
const CEO_CHAT_ID = process.env.TELEGRAM_CHAT_ID_CEO_REPORT;

/**
 * Supervayzer Agent'ni bir marta ishga tushiradi:
 * CRM'dan ma'lumot yig'adi -> Claude'ga yuboradi -> AgentIssue'larga yozadi.
 *
 * @param {object} opts
 * @param {boolean} [opts.dryRun=false] - true bo'lsa, DB'ga yozmaydi, faqat qaytaradi
 */
async function runSupervayzer({ dryRun = false } = {}) {
  const since = new Date(Date.now() - 24 * 3600 * 1000);

  const activeConvos = await prisma.conversation.findMany({
    where: { updatedAt: { gte: since } }
  });

  const formattedConvos = activeConvos.map(c => ({
    page: c.page,
    senderId: c.senderId,
    updatedAt: c.updatedAt,
    messagesCount: Array.isArray(c.messages) ? c.messages.length : 0,
    lastMessages: Array.isArray(c.messages) ? c.messages.slice(-5) : []
  }));

  const dmLogs = await prisma.agentLog.findMany({
    where: {
      agentName: "Instagram_DM_Agent",
      createdAt: { gte: since }
    },
    select: {
      status: true,
      latencyMs: true,
      errorMessage: true,
      createdAt: true,
      output: true
    }
  });

  const input = {
    deals: await descoCrm.getRecentDeals({ sinceHours: 24 }),
    calls: await descoCrm.getRecentCalls({ sinceHours: 24 }),
    instagram_conversations: formattedConvos,
    instagram_dm_logs: dmLogs
  };

  return withAgentLog("Supervayzer_Agent", input, async () => {
    const { json } = await callClaude(
      SUPERVAYZER_SYSTEM_PROMPT,
      JSON.stringify(input),
      { maxTokens: 2000 }
    );

    if (!json) {
      throw new Error("Supervayzer: Claude'dan valid JSON kelmadi");
    }

    if (!dryRun) {
      if (Array.isArray(json.issues)) {
        for (const issue of json.issues) {
          await prisma.agentIssue.create({
            data: {
              category: issue.category,
              severity: issue.severity,
              description: issue.description,
              evidence: issue.evidence,
              affectedEntity: issue.affected_entity || "umumiy",
            },
          });
        }
      }

      // Telegram'ga hisobot yuboramiz
      if (TG_TOKEN && CEO_CHAT_ID) {
        let msgText = `🔍 <b>Supervayzer AI: Anomaliyalar va xatoliklar tahlili</b>\n\n`;
        msgText += `📅 <b>Sana:</b> ${new Date().toLocaleString("uz-UZ")}\n`;
        msgText += `📊 <b>Tahlil davri:</b> ${json.period_analyzed || "oxirgi 24 soat"}\n\n`;
        
        if (json.issues && json.issues.length > 0) {
          msgText += `⚠️ <b>Aniqlangan muammolar (${json.issues.length} ta):</b>\n`;
          json.issues.forEach((issue, idx) => {
            const severityEmoji = issue.severity === "yuqori" ? "🔴" : (issue.severity === "orta" ? "🟡" : "🟢");
            msgText += `\n${idx + 1}. ${severityEmoji} <b>[${issue.category.toUpperCase()}]</b> (Daraja: ${issue.severity})\n`;
            msgText += `• <b>Tavsif:</b> ${issue.description}\n`;
            msgText += `• <b>Dalil:</b> ${issue.evidence}\n`;
            if (issue.affected_entity) msgText += `• <b>Mas'ul/Kanal:</b> ${issue.affected_entity}\n`;
          });
        } else {
          msgText += `✅ <b>Hech qanday muammo yoki xatolik aniqlanmadi.</b>\n`;
        }
        
        if (json.summary) {
          msgText += `\n📝 <b>Xulosa:</b> <i>${json.summary}</i>`;
        }
        
        try {
          await sendTelegramMessage(TG_TOKEN, CEO_CHAT_ID, msgText);
          console.log("[Supervayzer] CEO Telegram chatga hisobot yuborildi.");
        } catch (tgErr) {
          console.error("[Supervayzer] Telegramga xabar yuborishda xato:", tgErr.message);
        }
      }
    }

    return json;
  });
}

module.exports = { runSupervayzer };
