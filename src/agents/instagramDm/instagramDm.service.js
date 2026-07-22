const { callClaude } = require("../../core/claudeClient");
const { withAgentLog } = require("../../core/logger");
const descoCrm = require("../../integrations/descoCrm.client");
const { DILNOZA_SYSTEM_PROMPT } = require("./instagramDm.prompt");
const { extractLead } = require("./instagramDm.leadParser");

/**
 * @param {object} params
 * @param {Array<{role:string, text:string}>} params.conversationHistory - oxirgi ~10 xabar
 * @param {string} params.newMessage
 * @param {"desco_premium"|"the_choy"} params.page
 */
async function handleIncomingDm({ conversationHistory, newMessage, page }) {
  const input = { conversation_history: conversationHistory, new_message: newMessage, page };

  return withAgentLog("Instagram_DM_Agent", input, async () => {
    // Dilnoza oddiy matn qaytaradi (JSON emas) - lead ma'lumoti matn ichidagi
    // <LEAD_DATA>...</LEAD_DATA> yashirin blokda keladi.
    const { raw } = await callClaude(
      DILNOZA_SYSTEM_PROMPT,
      JSON.stringify(input),
      { maxTokens: 500, expectJson: false }
    );

    const { visibleText, leadData } = extractLead(raw);

    if (leadData && leadData.name && leadData.phone) {
      await descoCrm.createLead({
        name: leadData.name,
        phone: leadData.phone,
        productInterest: leadData.product,
        source: "instagram_dm",
      });
    }

    return {
      reply_text: visibleText,
      lead_detected: Boolean(leadData && leadData.name && leadData.phone),
      lead_data: leadData,
    };
  });
}

module.exports = { handleIncomingDm };
