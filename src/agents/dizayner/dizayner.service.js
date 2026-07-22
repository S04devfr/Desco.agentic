const { callClaude } = require("../../core/claudeClient");
const { withAgentLog } = require("../../core/logger");
const { DIZAYNER_SYSTEM_PROMPT } = require("./dizayner.prompt");

/**
 * @param {object} params
 * @param {string} params.requestText - Mirabbos yoki Rivojlantirish Agent'dan kelgan so'rov
 * @param {"desco_premium"|"the_choy"} params.brand
 * @param {string} [params.context] - Rivojlantirish Agent'dan kelgan qo'shimcha brif
 */
async function generateDesignBrief({ requestText, brand, context = "" }) {
  const input = { request_text: requestText, brand, context };

  return withAgentLog("Dizayner_Agent", input, async () => {
    const { json } = await callClaude(
      DIZAYNER_SYSTEM_PROMPT,
      JSON.stringify(input),
      { maxTokens: 1200 }
    );
    if (!json) throw new Error("Dizayner Agent: Claude'dan valid JSON kelmadi");

    // TODO: agar Adobe/Canva MCP ulangan bo'lsa, har bir variant.generation_prompt
    // shu vositaga uzatilib, haqiqiy rasm generatsiya qilinishi mumkin.
    return json;
  });
}

module.exports = { generateDesignBrief };
