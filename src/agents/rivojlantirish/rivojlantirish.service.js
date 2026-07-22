const { callClaude } = require("../../core/claudeClient");
const { withAgentLog } = require("../../core/logger");
const descoCrm = require("../../integrations/descoCrm.client");
const { RIVOJLANTIRISH_SYSTEM_PROMPT } = require("./rivojlantirish.prompt");
const { generateDesignBrief } = require("../dizayner/dizayner.service");

async function runRivojlantirish({ dryRun = false } = {}) {
  const input = {
    deals: await descoCrm.getRecentDeals({ sinceHours: 24 * 30 }), // 30 kunlik tarix
    // TODO: the_choy_instagram_insights, facebook_lead_ads_spend shu yerga qo'shiladi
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
