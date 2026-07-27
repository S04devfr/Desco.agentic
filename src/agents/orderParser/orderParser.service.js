const { callClaude } = require("../../core/claudeClient");
const { withAgentLog } = require("../../core/logger");

const ORDER_PARSER_SYSTEM_PROMPT = `Sen Desco Premium va The CHOY kompaniyalarining buyurtmalarni (zakazlarni) tahlil qiluvchi AI agentisan. 
Sizga guruh a'zolaridan kelgan Telegram xabari matni beriladi. Xabarni o'qib, unda yangi buyurtma (zakaz) haqida ma'lumot borligini tekshir.
Menejerlar buyurtmalarni har xil formatda yozishi mumkin.

Agar xabarda yangi buyurtma haqida ma'lumot bo'lsa (masalan: mahsulot nomi, narx, telefon, manzil va hk.), uni quyidagi JSON formatida qaytar:
{
  "is_order": true,
  "sana": "Buyurtma berilgan sana (agar yozilmagan bo'lsa, bugungi sana) DD.MM.YYYY formatida. Masalan: 22.07.2026",
  "ism": "Mijoz ismi (agar matnda ism aniq topilmasa, 'Noma'lum' deb yoz yoki buyurtmani yakunlovchi so'zni yoz, masalan 'Baraka')",
  "telefon": "Mijoz telefon raqami (agar +998 bo'lmasa, +998 qo'shib formatla, masalan +99899252430)",
  "shahar": "Mijoz yashaydigan shahar (masalan 'Toshkent', 'Nukus', 'Andijon')",
  "jamiSumma": "Jami to'lanishi kerak bo'lgan summa (faqat raqamlar va bo'sh joylar bilan, masalan '4 900 000')",
  "mahsulot": "Buyurtma qilingan mahsulotlar va ularning narxlari haqida batafsil ma'lumot (masalan 'Массажер 6 ta: 1.600.000, Xadya nabor: 3.300.000')",
  "keyingiTolovSanasi": "Mijoz keyingi to'lovni amalga oshirishi kutilayotgan sana (odatda bugungi sanadan 30 kun keyingi sana qilib belgilaysan) DD.MM.YYYY formatida. Masalan: 22.08.2026"
}

Agar xabar buyurtma emas, shunchaki savol, salomlashish yoki boshqa mavzuda bo'lsa, faqat quyidagi JSON ni qaytar:
{
  "is_order": false
}

MUHIM: Javobda faqat va faqat to'g'ri JSON qaytarilishi kerak, boshqa hech qanday izoh qo'shma.`;

async function parseOrderText(messageText) {
  const today = new Date();
  const input = {
    message_text: messageText,
    today_date: today.toLocaleDateString("uz-UZ", { day: "2-digit", month: "2-digit", year: "numeric" }),
  };

  return withAgentLog("OrderParser_Agent", input, async () => {
    try {
      const { json } = await callClaude(
        ORDER_PARSER_SYSTEM_PROMPT,
        JSON.stringify(input),
        { maxTokens: 1000, expectJson: true }
      );

      if (!json) {
        return { is_order: false };
      }
      return json;
    } catch (err) {
      console.error("[OrderParser] Tahlil qilishda xatolik:", err.message);
      return { is_order: false };
    }
  });
}

module.exports = { parseOrderText };
