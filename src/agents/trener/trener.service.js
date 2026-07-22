const { callClaude } = require("../../core/claudeClient");
const { withAgentLog } = require("../../core/logger");
const { prisma } = require("../../core/prisma");
const { sendTelegramMessage } = require("../../integrations/telegram.client");
const { resolveChatId } = require("../../core/staffDirectory");
const { TRENER_SYSTEM_PROMPT } = require("./trener.prompt");

const TELEGRAM_TOKEN = process.env.TELEGRAM_BOT_TOKEN_TRENER;

async function runTrener({ dryRun = false } = {}) {
  const openIssues = await prisma.agentIssue.findMany({
    where: { status: "ochiq" },
  });

  if (openIssues.length === 0) {
    console.log("[Trener] Ochiq muammo yo'q, hech narsa qilinmadi.");
    return { tasks: [] };
  }

  const input = { issues: openIssues };

  return withAgentLog("Trener_Agent", input, async () => {
    const { json } = await callClaude(
      TRENER_SYSTEM_PROMPT,
      JSON.stringify(input),
      { maxTokens: 2000 }
    );

    if (!json) throw new Error("Trener: Claude'dan valid JSON kelmadi");

    if (!dryRun && Array.isArray(json.tasks)) {
      for (const task of json.tasks) {
        await prisma.agentTask.create({
          data: {
            issueId: task.related_issue_id || null,
            assignedTo: task.assigned_to,
            description: task.task_description,
            deadline: new Date(task.deadline),
            priority: task.priority,
            coachingNote: task.coaching_note || null,
            requiresPersonalContact: Boolean(task.requires_personal_contact),
          },
        });

        // Shaxsiy aloqa talab qiluvchi vazifalar uchun DARHOL Telegram xabar
        if (task.requires_personal_contact) {
          const chatId = await resolveChatId(task.assigned_to);
          if (!chatId) {
            console.error(
              `[Trener] "${task.assigned_to}" StaffContact jadvalida topilmadi — xabar yuborilmadi. Uni /scripts/seedStaff.js orqali qo'shing.`
            );
          } else {
            await sendTelegramMessage(
              TELEGRAM_TOKEN,
              chatId,
              `⚠️ Zudlik bilan: ${task.task_description}\nMuddat: ${task.deadline}`
            );
          }
        }
      }

      // Ishlangan issue'larni "vazifaga_aylandi" deb belgilaymiz
      const issueIds = openIssues.map((i) => i.id);
      await prisma.agentIssue.updateMany({
        where: { id: { in: issueIds } },
        data: { status: "vazifaga_aylandi" },
      });
    }

    return json;
  });
}

module.exports = { runTrener };
