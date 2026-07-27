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
  console.log("📥 Instagram webhook qabul qilindi:", JSON.stringify(req.body, null, 2));
  res.sendStatus(200);

  try {
    const entries = req.body.entry || [];
    for (const entry of entries) {
      const messaging = entry.messaging || [];
      for (const event of messaging) {
        const senderId = event.sender?.id;
        const text = event.message?.text;
        if (!senderId || !text) {
          console.log("ℹ️ Sender yoki text yo'q, o'tkazib yuborildi.");
          continue;
        }

        console.log(`👤 Kelgan DM: Sender ID = ${senderId}, Matn = "${text}"`);
        const page = entry.id === process.env.THE_CHOY_PAGE_ID ? "the_choy" : "desco_premium";
        const conversationHistory = await getConversationHistory(page, senderId);

        console.log(`🧠 AI javob tayyorlamoqda... (Oldingi xabarlar soni: ${conversationHistory.length})`);
        const result = await handleIncomingDm({
          conversationHistory,
          newMessage: text,
          page,
        });

        console.log(`📤 Instagram'ga javob yuborilmoqda: "${result.reply_text}"`);
        await sendInstagramReply(senderId, result.reply_text, page);
        await appendToHistory(page, senderId, text, result.reply_text);
        console.log("✅ Javob yuborildi va tarixga yozildi.");
      }
    }
  } catch (err) {
    console.error("[Instagram DM webhook xato]", err.message);
  }
}

module.exports = { verifyWebhookController, receiveMessageController };
