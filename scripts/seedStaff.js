/**
 * Xodim/menejerlarni StaffContact jadvaliga qo'shish uchun oddiy CLI skript.
 *
 * Telegram chat_id'ni topish usuli: xodim @userinfobot ga /start yozadi,
 * bot unga o'zining chat_id raqamini qaytaradi.
 *
 * Ishlatish:
 *   node scripts/seedStaff.js "Aziz" sotuv_menejeri 123456789
 *   node scripts/seedStaff.js "Diyor" sotuv_menejeri 987654321
 *   node scripts/seedStaff.js "Texnik jamoa" texnik_jamoa 555555555
 */
require("dotenv").config();
const { prisma } = require("../src/core/prisma");

async function main() {
  const [displayName, role, telegramChatId] = process.argv.slice(2);

  if (!displayName || !role || !telegramChatId) {
    console.log(
      'Ishlatish: node scripts/seedStaff.js "<Ism>" <sotuv_menejeri|texnik_jamoa|admin> <telegram_chat_id>'
    );
    process.exit(1);
  }

  const contact = await prisma.staffContact.upsert({
    where: { displayName },
    update: { role, telegramChatId, active: true },
    create: { displayName, role, telegramChatId },
  });

  console.log("Saqlandi:", contact);
  process.exit(0);
}

main().catch((err) => {
  console.error("Xato:", err.message);
  process.exit(1);
});
