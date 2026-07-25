require('dotenv').config();
const TelegramBot = require('node-telegram-bot-api');

const tokens = {
  QARZDORLIK: process.env.TELEGRAM_BOT_TOKEN_QARZDORLIK,
  TRENER: process.env.TELEGRAM_BOT_TOKEN_TRENER,
  DIZAYNER: process.env.TELEGRAM_BOT_TOKEN_DIZAYNER
};

async function checkToken(name, token) {
  if (!token) {
    console.log(`❌ ${name} tokeni .env faylda aniqlanmadi.`);
    return;
  }
  console.log(`⏳ ${name} tokeni tekshirilmoqda: ${token.substring(0, 10)}...`);
  try {
    const bot = new TelegramBot(token);
    const me = await bot.getMe();
    console.log(`✅ ${name} ulanish muvaffaqiyatli! Username: @${me.username}, Name: ${me.first_name}`);
  } catch (err) {
    console.error(`❌ ${name} tokenida xatolik: ${err.message}`);
  }
}

async function main() {
  await checkToken("QARZDORLIK", tokens.QARZDORLIK);
  await checkToken("TRENER", tokens.TRENER);
  await checkToken("DIZAYNER", tokens.DIZAYNER);
}

main();
