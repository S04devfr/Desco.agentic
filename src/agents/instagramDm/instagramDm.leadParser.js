const LEAD_TAG_REGEX = /<LEAD_DATA>([\s\S]*?)<\/LEAD_DATA>/;

/**
 * Dilnoza javobidan mijozga ko'rinadigan matnni va yashirin lead blokini ajratadi.
 * <LEAD_DATA> blok HECH QACHON mijozga yuborilmasligi shart — shu funksiya buni kafolatlaydi.
 *
 * @param {string} rawText
 * @returns {{visibleText: string, leadData: object|null}}
 */
function extractLead(rawText) {
  if (!rawText) return { visibleText: "", leadData: null };

  const match = rawText.match(LEAD_TAG_REGEX);
  const visibleText = rawText.replace(LEAD_TAG_REGEX, "").trim();

  if (!match) return { visibleText, leadData: null };

  try {
    const leadData = JSON.parse(match[1].trim());
    return { visibleText, leadData };
  } catch {
    return { visibleText, leadData: null };
  }
}

module.exports = { extractLead };
