/**
 * Telefon raqamini maskalaydi — Supervayzer/Rivojlantirish darajasidagi
 * agentlarga to'liq PII yuborilmasligi uchun.
 * +998901234567 -> +998 90 *** ** 67
 */
function maskPhone(phone) {
  if (!phone) return "";
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 9) return "***";
  const last2 = digits.slice(-2);
  const first5 = digits.slice(0, 5);
  return `+${first5} *** ** ${last2}`;
}

module.exports = { maskPhone };
