const { handleIncomingDm } = require("./instagramDm.service");
const { verifyWebhook, sendInstagramReply } = require("../../integrations/instagramMeta.client");
const { getConversationHistory, appendToHistory } = require("./instagramDm.history");

/** GET /webhooks/instagram — Meta verifikatsiya so'rovi */
function verifyWebhookController(req, res) {
  const result = verifyWebhook(req.query);
  if (result.ok) {
    return res.status(200).send(result.challenge);
  }
  return res.sendStatus(403);
}

/** POST /webhooks/instagram — kelgan DM'lar shu yerga tushadi */
async function receiveMessageController(req, res) {
  // Meta darhol 200 kutadi, biz asosiy ishni fon jarayonida bajaramiz.
  res.sendStatus(200);

  try {
    const entries = req.body.entry || [];
    for (const entry of entries) {
      const messaging = entry.messaging || [];
      for (const event of messaging) {
        const senderId = event.sender?.id;
        const text = event.message?.text;
        if (!senderId || !text) continue;

        const page = entry.id === process.env.THE_CHOY_PAGE_ID ? "the_choy" : "desco_premium";
        const conversationHistory = await getConversationHistory(page, senderId);

        const result = await handleIncomingDm({
          conversationHistory,
          newMessage: text,
          page,
        });

        await sendInstagramReply(senderId, result.reply_text);
        await appendToHistory(page, senderId, text, result.reply_text);
      }
    }
  } catch (err) {
    console.error("[Instagram DM webhook xato]", err.message);
  }
}

module.exports = { verifyWebhookController, receiveMessageController };
