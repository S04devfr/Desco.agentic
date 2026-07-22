const test = require("node:test");
const assert = require("node:assert");
const { calcStage } = require("../src/agents/qarzdorlik/qarzdorlik.stage");

const today = new Date("2026-07-22T00:00:00");

test("to'lov muddati hali uzoq bo'lsa -> yoq", () => {
  const row = { keyingiTolovSanasi: "2026-08-01", eslatmaSoni: "0", holat: "kutilmoqda" };
  assert.strictEqual(calcStage(row, today), "yoq");
});

test("2 kun qolganda -> yaqinlashmoqda", () => {
  const row = { keyingiTolovSanasi: "2026-07-24", eslatmaSoni: "0", holat: "kutilmoqda" };
  assert.strictEqual(calcStage(row, today), "yaqinlashmoqda");
});

test("bugun to'lov kuni -> yaqinlashmoqda", () => {
  const row = { keyingiTolovSanasi: "2026-07-22", eslatmaSoni: "0", holat: "kutilmoqda" };
  assert.strictEqual(calcStage(row, today), "yaqinlashmoqda");
});

test("1 kun kechikkan, kam eslatma -> kechikkan", () => {
  const row = { keyingiTolovSanasi: "2026-07-21", eslatmaSoni: "1", holat: "kechikkan" };
  assert.strictEqual(calcStage(row, today), "kechikkan");
});

test("2+ marta eslatilgan-u kechikkan -> menejerga_uzatildi", () => {
  const row = { keyingiTolovSanasi: "2026-07-21", eslatmaSoni: "2", holat: "kechikkan" };
  assert.strictEqual(calcStage(row, today), "menejerga_uzatildi");
});

test("3 kundan ortiq kechikkan -> menejerga_uzatildi", () => {
  const row = { keyingiTolovSanasi: "2026-07-15", eslatmaSoni: "0", holat: "kechikkan" };
  assert.strictEqual(calcStage(row, today), "menejerga_uzatildi");
});

test("to'langan bo'lsa -> yoq", () => {
  const row = { keyingiTolovSanasi: "2026-07-10", eslatmaSoni: "3", holat: "to'landi" };
  assert.strictEqual(calcStage(row, today), "yoq");
});
