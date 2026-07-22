const { prisma } = require("./prisma");

/**
 * Trener va Qarzdorlik agentlari xodim ismini (Claude javobidagi "assigned_to"
 * yoki mas'ul menejer) Telegram chat_id'ga aylantirish uchun shu funksiyani ishlatadi.
 *
 * Agar xodim StaffContact jadvalida topilmasa, null qaytariladi va chaqiruvchi
 * kod buni log qilib, xabarni yubormay to'xtatishi kerak (noto'g'ri odamga
 * ketib qolishining oldini olish uchun).
 *
 * @param {string} displayName
 * @returns {Promise<string|null>}
 */
async function resolveChatId(displayName) {
  if (!displayName) return null;
  const contact = await prisma.staffContact.findFirst({
    where: { displayName, active: true },
  });
  return contact ? contact.telegramChatId : null;
}

/** Barcha faol xodimlar ro'yxati — debug/admin ehtiyoji uchun */
async function listActiveStaff() {
  return prisma.staffContact.findMany({ where: { active: true } });
}

module.exports = { resolveChatId, listActiveStaff };
