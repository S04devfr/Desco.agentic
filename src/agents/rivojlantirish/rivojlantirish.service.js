const { callClaude } = require("../../core/claudeClient");
const { withAgentLog } = require("../../core/logger");
const descoCrm = require("../../integrations/descoCrm.client");
const { RIVOJLANTIRISH_SYSTEM_PROMPT } = require("./rivojlantirish.prompt");
const { generateDesignBrief } = require("../dizayner/dizayner.service");

async function runRivojlantirish({ dryRun = false } = {}) {
  const since30Days = new Date(Date.now() - 30 * 24 * 3600 * 1000);
  const prismaInstance = require("../../core/prisma").prisma;

  const issues = await prismaInstance.agentIssue.findMany({
    where: { createdAt: { gte: since30Days } }
  });

  const tasks = await prismaInstance.agentTask.findMany({
    where: { createdAt: { gte: since30Days } }
  });

  const input = {
    deals: await descoCrm.getRecentDeals({ sinceHours: 24 * 30 }),
    historical_issues: issues,
    historical_tasks: tasks
  };

  return withAgentLog("Rivojlantirish_Agent", input, async () => {
    const { json } = await callClaude(
      RIVOJLANTIRISH_SYSTEM_PROMPT,
      JSON.stringify(input),
      { maxTokens: 2500 }
    );
    if (!json) throw new Error("Rivojlantirish: Claude'dan valid JSON kelmadi");

    if (!dryRun) {
      for (const opp of json.opportunities || []) {
        if (opp.design_brief_for_designer_agent) {
          // Avtomatik ravishda Dizayner Agent'ga uzatiladi
          await generateDesignBrief({
            requestText: opp.design_brief_for_designer_agent,
            brand: "desco_premium", // TODO: opportunity kontekstidan aniqlash mumkin
            context: opp.recommendation,
          });
        }
      }
    }

    return json;
  });
}

module.exports = { runRivojlantirish };
