const test = require("node:test");
const assert = require("node:assert");
const { extractLead } = require("../src/agents/instagramDm/instagramDm.leadParser");

test("lead ma'lumoti yo'q bo'lganda faqat matn qaytadi", () => {
  const raw = "Ассалому алайкум! 6 функциялик массажёримиз 1 800 000 сўм туради 😊";
  const { visibleText, leadData } = extractLead(raw);
  assert.strictEqual(visibleText, raw.trim());
  assert.strictEqual(leadData, null);
});

test("LEAD_DATA bloki mijozga ko'rinadigan matndan olib tashlanadi", () => {
  const raw =
    'Раҳмат! Мутахассисларимиз тез орада боғланишади 😊\n<LEAD_DATA>{"name":"Aziz","phone":"+998901234567","product":"6 funksiyali massajyor","city":"Toshkent","payment_type":"nasiya","installment_months":6}</LEAD_DATA>';
  const { visibleText, leadData } = extractLead(raw);
  assert.ok(!visibleText.includes("LEAD_DATA"));
  assert.strictEqual(leadData.name, "Aziz");
  assert.strictEqual(leadData.phone, "+998901234567");
  assert.strictEqual(leadData.installment_months, 6);
});

test("buzilgan JSON bo'lsa, leadData null bo'ladi lekin matn saqlanadi", () => {
  const raw = "Яхши!\n<LEAD_DATA>{buzilgan json}</LEAD_DATA>";
  const { visibleText, leadData } = extractLead(raw);
  assert.strictEqual(visibleText, "Яхши!");
  assert.strictEqual(leadData, null);
});

test("bo'sh matn xato bermaydi", () => {
  const { visibleText, leadData } = extractLead("");
  assert.strictEqual(visibleText, "");
  assert.strictEqual(leadData, null);
});
