const { prisma } = require("../../core/prisma");

const MAX_HISTORY_MESSAGES = 10;

/**
 * @param {"desco_premium"|"the_choy"} page
 * @param {string} senderId
 * @returns {Promise<Array<{role: string, text: string, at: string}>>}
 */
async function getConversationHistory(page, senderId) {
  const convo = await prisma.conversation.findUnique({
    where: { platform_page_senderId: { platform: "instagram", page, senderId } },
  });
  return convo ? convo.messages : [];
}

/**
 * Yangi foydalanuvchi xabari va agent javobini tarixga qo'shadi,
 * oxirgi MAX_HISTORY_MESSAGES tasini saqlab qoladi (token tejash uchun).
 */
async function appendToHistory(page, senderId, userText, replyText) {
  const existing = await getConversationHistory(page, senderId);
  const now = new Date().toISOString();
  const updated = [
    ...existing,
    { role: "user", text: userText, at: now },
    { role: "assistant", text: replyText, at: now },
  ].slice(-MAX_HISTORY_MESSAGES);

  await prisma.conversation.upsert({
    where: { platform_page_senderId: { platform: "instagram", page, senderId } },
    update: { messages: updated },
    create: { platform: "instagram", page, senderId, messages: updated },
  });
}

module.exports = { getConversationHistory, appendToHistory };
