/**
 * Qo'shimcha xavfsizlik qatlami — promptga ishonib qolmaslik uchun.
 * Claude chiqishida tasodifan tahdid ohangidagi so'z chiqib qolsa,
 * xabar yuborilishidan OLDIN shu yerda bloklanadi.
 */

const BLOCKED_PATTERNS = [
  /sud/i,
  /huquqiy chora/i,
  /jarima/i,
  /javobgarlik(ka tortamiz)?/i,
  /qamoq/i,
  /militsiya|politsiya/i,
  /qarzingizni?\s+(darhol|hoziroq)\s+to'la/i,
];

/**
 * @param {string} text
 * @returns {{safe: boolean, reason?: string}}
 */
function guardDebtMessage(text) {
  for (const pattern of BLOCKED_PATTERNS) {
    if (pattern.test(text)) {
      return { safe: false, reason: `Taqiqlangan ohang aniqlandi: ${pattern}` };
    }
  }
  return { safe: true };
}

module.exports = { guardDebtMessage };
