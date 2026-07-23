/**
 * Berilgan sheet qatori va bugungi sana asosida qaysi bosqichda ekanini
 * hisoblaydi.
 *
 * @param {object} row
 * @param {Date} today
 * @returns {"yoq" | "yaqinlashmoqda" | "kechikkan" | "menejerga_uzatildi"}
 */
function calcStage(row, today = new Date()) {
  const holatClean = (row.holat || "").toLowerCase().trim();
  const tolovClean = (row.tolovHolati || "").toLowerCase().trim();

  // Agar to'langan bo'lsa
  if (holatClean.includes("toland") || tolovClean.includes("toland") || holatClean.includes("to'land")) {
    return "yoq";
  }

  const dueDate = parseUzbekDate(row.keyingiTolovSanasi);
  if (!dueDate) return "yoq"; // Noto'g'ri yoki bo'sh sana bo'lsa, o'tkazib yuboramiz

  const diffDays = Math.floor((dueDate - stripTime(today)) / 86400000);
  const reminderCount = Number(row.eslatmaSoni || 0);

  if (diffDays > 2) return "yoq"; // hali erta
  if (diffDays >= 0) return "yaqinlashmoqda"; // 0-2 kun qoldi
  if (diffDays >= -3) return reminderCount >= 2 ? "menejerga_uzatildi" : "kechikkan";
  return "menejerga_uzatildi"; // 3 kundan ko'p kechikkan
}

/**
 * Uzbekcha/Yevropacha sana formatini (DD.MM.YYYY yoki DD MM YYYY) JS Date formatiga o'tkazadi.
 * YYYY-MM-DD formatini ham qo'llab-quvvatlaydi.
 */
function parseUzbekDate(dateStr) {
  if (!dateStr) return null;
  const cleaned = dateStr.replace(/[\s.-]+/g, " ").trim();
  const parts = cleaned.split(" ");
  if (parts.length === 3) {
    if (parts[0].length === 4) {
      // YYYY MM DD format
      const year = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10) - 1;
      const day = parseInt(parts[2], 10);
      if (!isNaN(day) && !isNaN(month) && !isNaN(year)) {
        return new Date(year, month, day);
      }
    } else {
      // DD MM YYYY format
      const day = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10) - 1;
      const year = parseInt(parts[2], 10);
      if (!isNaN(day) && !isNaN(month) && !isNaN(year)) {
        return new Date(year, month, day);
      }
    }
  }
  const d = new Date(dateStr);
  return isNaN(d.getTime()) ? null : d;
}

function stripTime(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

module.exports = { calcStage, parseUzbekDate };
