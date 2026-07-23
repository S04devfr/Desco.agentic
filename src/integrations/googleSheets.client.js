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
const ORDERS_RANGE = process.env.GOOGLE_SHEETS_ORDERS_RANGE || "'Buyurtmalar'!A4:K";
const CREDENTIALS_PATH = process.env.GOOGLE_SHEETS_CREDENTIALS_JSON;

function isConfigured() {
  const creds = CREDENTIALS_PATH || process.env.GOOGLE_SHEETS_CREDENTIALS_JSON_STRING;
  return Boolean(SPREADSHEET_ID && creds);
}

async function getSheetsClient() {
  const authConfig = {
    scopes: ["https://www.googleapis.com/auth/spreadsheets"],
  };

  const credsJson = process.env.GOOGLE_SHEETS_CREDENTIALS_JSON_STRING || CREDENTIALS_PATH;
  if (credsJson && credsJson.trim().startsWith("{")) {
    try {
      authConfig.credentials = JSON.parse(credsJson);
    } catch (err) {
      console.error("[getSheetsClient] Google credentials JSON parslashda xato:", err.message);
    }
  } else {
    authConfig.keyFile = CREDENTIALS_PATH;
  }

  const auth = new google.auth.GoogleAuth(authConfig);
  return google.sheets({ version: "v4", auth });
}

const COLUMNS = [
  "mijozId",               // A: №
  "sana",                   // B: Сана
  "ism",                    // C: Клиент Исми
  "telefon",                // D: Нумер (phone)
  "shahar",                 // E: Шахар
  "jamiSumma",              // F: Суммаси
  "mahsulot",               // G: Махсулот
  "holat",                  // H: Холати
  "tolovHolati",            // I: Охирги гаплашилган сана (tolandi / date)
  "keyingiTolovSanasi",     // J: Кайта чикиш (Next callback date)
  "masulMenejer",           // K: (Optional / Column K)
];

async function readDebtRows() {
  const { updateAgentAction } = require("../core/logger");
  updateAgentAction("📄 Sheets yangilanmoqda");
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
    const obj = { _rowIndex: idx + 4 }; // +4: data starts from A4
    COLUMNS.forEach((col, i) => (obj[col] = row[i] ? row[i].trim() : ""));
    return obj;
  });
}

/**
 * @param {number} rowIndex - Row index in Google Sheets
 * @param {{eslatmaSoni: number, oxirgiEslatmaSanasi: string}} updates
 */
async function updateReminderCount(rowIndex, updates) {
  // Eslatma hisobi ma'lumotlar bazasida (DebtorReminder modelida) yuritilishi sababli,
  // va foydalanuvchining jadvali tuzilishini buzib qo'ymaslik uchun, bu yozish funksiyasi
  // o'chirildi (no-op). Bu jadvalni 100% xavfsiz (faqat o'qiladigan) saqlaydi.
  console.log(`[GoogleSheets Client] Eslatma yozilmadi (baza orqali boshqariladi): row=${rowIndex}`, updates);
  return;
}

/**
 * Yangi buyurtmani Google Sheets jadvalining oxiriga yozadi.
 *
 * @param {object} orderData
 * @returns {Promise<number>} - yangi qo'shilgan buyurtma ID si (№)
 */
async function appendDebtRow(orderData, clearFirst = false) {
  const { updateAgentAction } = require("../core/logger");
  updateAgentAction("📄 Sheets yangilanmoqda");
  if (!isConfigured()) {
    console.log("[MOCK] Sheets yangi qator append qilindi:", orderData);
    return 999;
  }
  
  const sheets = await getSheetsClient();

  if (clearFirst) {
    try {
      await sheets.spreadsheets.values.clear({
        spreadsheetId: SPREADSHEET_ID,
        range: "'Buyurtmalar'!A4:K1000",
      });
      console.log("[GoogleSheets] Buyurtmalar varag'i A4:K1000 tozalandi.");
    } catch (clearErr) {
      console.warn("Jadvalni tozalashda xatolik:", clearErr.message);
    }
  }
  
  // 1. A3:K3 da sarlavhalar (headers) borligini ta'minlaymiz
  try {
    const headerRes = await sheets.spreadsheets.values.get({
      spreadsheetId: SPREADSHEET_ID,
      range: "'Buyurtmalar'!A3:K3",
    });
    const headerRows = headerRes.data.values || [];
    if (headerRows.length === 0 || !headerRows[0][0]) {
      const headers = [
        "T/r (№)",
        "Sana",
        "Mijoz Ismi",
        "Telefon",
        "Shahar",
        "Jami Summa (so'm)",
        "Mahsulot",
        "Holat",
        "Oxirgi Aloqa",
        "Muddati (Qayta chiqish)",
        "Mas'ul Menejer"
      ];
      await sheets.spreadsheets.values.update({
        spreadsheetId: SPREADSHEET_ID,
        range: "'Buyurtmalar'!A3:K3",
        valueInputOption: "RAW",
        requestBody: {
          values: [headers]
        }
      });
    }
  } catch (err) {
    console.warn("Sarlavhalarni tekshirishda xato:", err.message);
  }

  // 2. Oxirgi tartib raqam va yangi qator indeksini aniqlash uchun jadvalni o'qiymiz
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: SPREADSHEET_ID,
    range: ORDERS_RANGE,
  });
  
  const rawRows = res.data.values || [];
  // Faqat haqiqiy ma'lumotga ega qatorlarni filtrlaymiz (Column A to'la bo'lgan qatorlar)
  const validRows = rawRows.filter(r => r && r.length > 0 && r[0] && r[0].trim() !== "");
  
  let nextIdNum = 1;
  if (validRows.length > 0) {
    const lastRow = validRows[validRows.length - 1];
    const lastId = lastRow[0];
    const lastNum = parseInt(lastId, 10);
    if (!isNaN(lastNum)) {
      nextIdNum = lastNum + 1;
    }
  }

  // 3. Qator ma'lumotlarini yig'amiz
  const newRow = [
    nextIdNum.toString(),               // A: №
    orderData.sana || "",               // B: Sana
    orderData.ism || "",                // C: Mijoz Ismi
    orderData.telefon || "",            // D: Telefon
    orderData.shahar || "",             // E: Shahar
    orderData.jamiSumma || "",          // F: Jami Summa
    orderData.mahsulot || "",           // G: Mahsulot
    orderData.holat || "yangi",         // H: Holati
    "",                                 // I: Oxirgi Aloqa
    orderData.keyingiTolovSanasi || "", // J: Muddati (Qayta chiqish)
    orderData.masulMenejer || ""        // K: Mas'ul menejer
  ];

  // 4. Ma'lumotlarni aniq o'z qatoriga yo'naltiramiz (hech qanday siljish bo'lmaydi)
  const targetRowIndex = validRows.length + 4;
  const targetRange = `'Buyurtmalar'!A${targetRowIndex}:K${targetRowIndex}`;

  await sheets.spreadsheets.values.update({
    spreadsheetId: SPREADSHEET_ID,
    range: targetRange,
    valueInputOption: "RAW",
    requestBody: {
      values: [newRow]
    }
  });

  return nextIdNum;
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

module.exports = { readDebtRows, updateReminderCount, appendDebtRow, isConfigured };
