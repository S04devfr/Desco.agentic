const { callClaude } = require("../../core/claudeClient");
const { withAgentLog } = require("../../core/logger");
const descoCrm = require("../../integrations/descoCrm.client");
const { INSTAGRAM_DM_SYSTEM_PROMPT } = require("./instagramDm.prompt");

/**
 * @param {object} params
 * @param {Array<{role:string, text:string}>} params.conversationHistory - oxirgi ~10 xabar
 * @param {string} params.newMessage
 * @param {"desco_premium"|"the_choy"} params.page
 */
async function handleIncomingDm({ conversationHistory, newMessage, page }) {
  const input = { conversation_history: conversationHistory, new_message: newMessage, page };

  return withAgentLog("Instagram_DM_Agent", input, async () => {
    const { json } = await callClaude(
      INSTAGRAM_DM_SYSTEM_PROMPT,
      JSON.stringify(input),
      { maxTokens: 800 }
    );

    if (!json) throw new Error("Instagram DM Agent: Claude'dan valid JSON kelmadi");

    if (json.lead_detected && json.lead_data) {
      await descoCrm.createLead({
        name: json.lead_data.name,
        phone: json.lead_data.phone,
        productInterest: json.lead_data.product_interest,
        source: "instagram_dm",
      });
    }

    return json;
  });
}

module.exports = { handleIncomingDm };
