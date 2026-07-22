const { callClaude } = require("../../core/claudeClient");
const { withAgentLog } = require("../../core/logger");
const { prisma } = require("../../core/prisma");
const descoCrm = require("../../integrations/descoCrm.client");
const { SUPERVAYZER_SYSTEM_PROMPT } = require("./supervayzer.prompt");

/**
 * Supervayzer Agent'ni bir marta ishga tushiradi:
 * CRM'dan ma'lumot yig'adi -> Claude'ga yuboradi -> AgentIssue'larga yozadi.
 *
 * @param {object} opts
 * @param {boolean} [opts.dryRun=false] - true bo'lsa, DB'ga yozmaydi, faqat qaytaradi
 */
async function runSupervayzer({ dryRun = false } = {}) {
  const input = {
    deals: await descoCrm.getRecentDeals({ sinceHours: 24 }),
    calls: await descoCrm.getRecentCalls({ sinceHours: 24 }),
    // TODO: dilnoza/instagram_dm loglari va the_choy kunlik sotuvi shu yerga qo'shiladi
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

    if (!dryRun && Array.isArray(json.issues)) {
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

    return json;
  });
}

module.exports = { runSupervayzer };
