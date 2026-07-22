/**
 * Berilgan sheet qatori va bugungi sana asosida qaysi bosqichda ekanini
 * hisoblaydigan SOF funksiya (side-effect yo'q) — shuning uchun oson test qilinadi.
 *
 * @param {{keyingiTolovSanasi: string, eslatmaSoni: string|number, holat: string}} row
 * @param {Date} today
 * @returns {"yoq" | "yaqinlashmoqda" | "kechikkan" | "menejerga_uzatildi"}
 */
function calcStage(row, today = new Date()) {
  if (row.holat === "to'landi") return "yoq";

  const dueDate = new Date(row.keyingiTolovSanasi);
  const diffDays = Math.floor((dueDate - stripTime(today)) / 86400000);
  const reminderCount = Number(row.eslatmaSoni || 0);

  if (diffDays > 2) return "yoq"; // hali erta
  if (diffDays >= 0) return "yaqinlashmoqda"; // 0-2 kun qoldi
  if (diffDays >= -3) return reminderCount >= 2 ? "menejerga_uzatildi" : "kechikkan";
  return "menejerga_uzatildi"; // 3 kundan ko'p kechikkan
}

function stripTime(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

module.exports = { calcStage };
