/**
 * Google Sheets integratsiyasi — Qarzdorlik Agent uchun.
 * Jadval tuzilishi (A:K ustunlar):
 * mijoz_id | ism | telefon | mahsulot | jami_summa | oylik_tolov |
 * keyingi_tolov_sanasi | holat | eslatma_soni | oxirgi_eslatma_sanasi | mas'ul_menejer
 *
 * TODO(Mirabbos): GOOGLE_SHEETS_CREDENTIALS_JSON'ga service account
 * fayl yo'lini bering va spreadsheet'ni shu service account emailiga
 * "Editor" huquqi bilan ulashing.
 */

const { google } = require("googleapis");

const SPREADSHEET_ID = process.env.GOOGLE_SHEETS_SPREADSHEET_ID;
const RANGE = process.env.GOOGLE_SHEETS_RANGE || "Qarzdorlik!A2:K";
const CREDENTIALS_PATH = process.env.GOOGLE_SHEETS_CREDENTIALS_JSON;

function isConfigured() {
  return Boolean(SPREADSHEET_ID && CREDENTIALS_PATH);
}

async function getSheetsClient() {
  const auth = new google.auth.GoogleAuth({
    keyFile: CREDENTIALS_PATH,
    scopes: ["https://www.googleapis.com/auth/spreadsheets"],
  });
  return google.sheets({ version: "v4", auth });
}

const COLUMNS = [
  "mijozId",
  "ism",
  "telefon",
  "mahsulot",
  "jamiSumma",
  "oylikTolov",
  "keyingiTolovSanasi",
  "holat",
  "eslatmaSoni",
  "oxirgiEslatmaSanasi",
  "masulMenejer",
];

async function readDebtRows() {
  if (!isConfigured()) {
    return mockRows();
  }
  const sheets = await getSheetsClient();
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: SPREADSHEET_ID,
    range: RANGE,
  });
  const rows = res.data.values || [];
  return rows.map((row, idx) => {
    const obj = { _rowIndex: idx + 2 }; // +2: sarlavha qatori + 1-based index
    COLUMNS.forEach((col, i) => (obj[col] = row[i] || ""));
    return obj;
  });
}

/**
 * @param {number} rowIndex - haqiqiy qator raqami (Sheets'dagi, 1-based)
 * @param {{eslatmaSoni: number, oxirgiEslatmaSanasi: string}} updates
 */
async function updateReminderCount(rowIndex, updates) {
  if (!isConfigured()) {
    console.log("[MOCK] Sheets yangilanishi:", rowIndex, updates);
    return;
  }
  const sheets = await getSheetsClient();
  await sheets.spreadsheets.values.update({
    spreadsheetId: SPREADSHEET_ID,
    range: `Qarzdorlik!I${rowIndex}:J${rowIndex}`,
    valueInputOption: "RAW",
    requestBody: { values: [[updates.eslatmaSoni, updates.oxirgiEslatmaSanasi]] },
  });
}

function mockRows() {
  const today = new Date();
  const inTwoDays = new Date(today.getTime() + 2 * 86400000);
  const threeDaysAgo = new Date(today.getTime() - 3 * 86400000);
  return [
    {
      _rowIndex: 2,
      mijozId: "M-1001",
      ism: "Test Mijoz Bir",
      telefon: "+998901112233",
      mahsulot: "Massaj kreslo Pro",
      jamiSumma: "4500000",
      oylikTolov: "450000",
      keyingiTolovSanasi: inTwoDays.toISOString().slice(0, 10),
      holat: "kutilmoqda",
      eslatmaSoni: "0",
      oxirgiEslatmaSanasi: "",
      masulMenejer: "Aziz",
    },
    {
      _rowIndex: 3,
      mijozId: "M-1002",
      ism: "Test Mijoz Ikki",
      telefon: "+998907778899",
      mahsulot: "Massaj apparat Lite",
      jamiSumma: "1800000",
      oylikTolov: "300000",
      keyingiTolovSanasi: threeDaysAgo.toISOString().slice(0, 10),
      holat: "kechikkan",
      eslatmaSoni: "2",
      oxirgiEslatmaSanasi: threeDaysAgo.toISOString().slice(0, 10),
      masulMenejer: "Diyor",
    },
  ];
}

module.exports = { readDebtRows, updateReminderCount, isConfigured };
