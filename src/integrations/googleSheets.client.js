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

function cleanSheetName(rawRange) {
  if (!rawRange) return "";
  let cleaned = rawRange.replace(/^["']|["']$/g, "").trim();
  const match = cleaned.match(/^'?(.*?)'?(?:\s*!\s*.*)?$/);
  return match ? match[1].trim() : cleaned;
}

function getQarzdorlikSheetName() {
  return cleanSheetName(process.env.GOOGLE_SHEETS_RANGE) || "Qarzdorlik";
}

function getOrdersSheetName() {
  return cleanSheetName(process.env.GOOGLE_SHEETS_ORDERS_RANGE) || "Buyurtmalar";
}

let resolvedSheetNames = {};

async function getResolvedSheetName(sheets, spreadsheetId, baseName) {
  if (resolvedSheetNames[baseName]) {
    return resolvedSheetNames[baseName];
  }
  try {
    const meta = await sheets.spreadsheets.get({
      spreadsheetId: spreadsheetId,
    });
    const normalizedTarget = baseName.toLowerCase().replace(/['"!\s]/g, "").trim();
    const found = meta.data.sheets.find(s => {
      const title = s.properties.title.toLowerCase().replace(/['"!\s]/g, "").trim();
      return title === normalizedTarget || title.includes(normalizedTarget) || normalizedTarget.includes(title);
    });
    if (found) {
      resolvedSheetNames[baseName] = found.properties.title;
      console.log(`[GoogleSheets] Resolved "${baseName}" to actual tab title "${found.properties.title}"`);
      return found.properties.title;
    }
  } catch (err) {
    console.warn(`[GoogleSheets] Failed to resolve sheet name "${baseName}":`, err.message);
  }
  return baseName; // fallback
}

async function getSheetId(sheets, spreadsheetId, sheetName) {
  const actualSheetName = await getResolvedSheetName(sheets, spreadsheetId, sheetName);
  const meta = await sheets.spreadsheets.get({
    spreadsheetId: spreadsheetId,
  });
  const normalizedTarget = actualSheetName.toLowerCase().replace(/['"!\s]/g, "").trim();
  const sheet = meta.data.sheets.find(s => s.properties.title.toLowerCase().replace(/['"!\s]/g, "").trim() === normalizedTarget);
  if (!sheet) {
    throw new Error(`Sheet with name "${sheetName}" not found.`);
  }
  return sheet.properties.sheetId;
}

async function formatSheet(sheetName) {
  if (!isConfigured()) return;
  const sheets = await getSheetsClient();
  const actualSheetName = await getResolvedSheetName(sheets, SPREADSHEET_ID, sheetName);
  const sheetId = await getSheetId(sheets, SPREADSHEET_ID, actualSheetName);

  const requests = [];

  // 1. Set font family (Arial) and size for the entire range (A1:K1000)
  requests.push({
    repeatCell: {
      range: {
        sheetId: sheetId,
        startRowIndex: 0,
        endRowIndex: 1000,
        startColumnIndex: 0,
        endColumnIndex: 11
      },
      cell: {
        userEnteredFormat: {
          textFormat: {
            fontFamily: "Arial",
            fontSize: 10
          }
        }
      },
      fields: "userEnteredFormat.textFormat"
    }
  });

  // 2. Format header row (Row 3, 0-indexed index 2)
  // Background: Dark Slate #1e293b, Text: White, Bold, Centered, Middle aligned, Wrap
  requests.push({
    repeatCell: {
      range: {
        sheetId: sheetId,
        startRowIndex: 2,
        endRowIndex: 3,
        startColumnIndex: 0,
        endColumnIndex: 11
      },
      cell: {
        userEnteredFormat: {
          backgroundColor: { red: 0.12, green: 0.16, blue: 0.23 },
          textFormat: {
            foregroundColor: { red: 1.0, green: 1.0, blue: 1.0 },
            bold: true,
            fontSize: 10,
            fontFamily: "Arial"
          },
          horizontalAlignment: "CENTER",
          verticalAlignment: "MIDDLE",
          wrapStrategy: "WRAP"
        }
      },
      fields: "userEnteredFormat(backgroundColor,textFormat,horizontalAlignment,verticalAlignment,wrapStrategy)"
    }
  });

  // 3. Set borders for the grid (A3:K1000)
  const thinBorder = {
    style: "SOLID",
    color: { red: 0.8, green: 0.8, blue: 0.8 }
  };
  requests.push({
    updateBorders: {
      range: {
        sheetId: sheetId,
        startRowIndex: 2,
        endRowIndex: 1000,
        startColumnIndex: 0,
        endColumnIndex: 11
      },
      top: thinBorder,
      bottom: thinBorder,
      left: thinBorder,
      right: thinBorder,
      innerHorizontal: thinBorder,
      innerVertical: thinBorder
    }
  });

  // 4. Set alignments and formats per column for data rows (Row 4 to 1000, index 3 onwards)
  const columnsAlignment = [
    { col: 0, align: "CENTER" }, // A
    { col: 1, align: "CENTER" }, // B
    { col: 2, align: "LEFT" },   // C
    { col: 3, align: "CENTER" }, // D
    { col: 4, align: "LEFT" },   // E
    { col: 5, align: "RIGHT", format: "#,##0" }, // F
    { col: 6, align: "LEFT", wrap: "WRAP" },   // G
    { col: 7, align: "CENTER" }, // H
    { col: 8, align: "CENTER" }, // I
    { col: 9, align: "CENTER" }, // J
    { col: 10, align: "CENTER" } // K
  ];

  for (const colDef of columnsAlignment) {
    const cellFormat = {
      horizontalAlignment: colDef.align,
      verticalAlignment: "MIDDLE"
    };
    if (colDef.wrap) {
      cellFormat.wrapStrategy = colDef.wrap;
    }
    if (colDef.format) {
      cellFormat.numberFormat = {
        type: "NUMBER",
        pattern: colDef.format
      };
    }
    requests.push({
      repeatCell: {
        range: {
          sheetId: sheetId,
          startRowIndex: 3,
          endRowIndex: 1000,
          startColumnIndex: colDef.col,
          endColumnIndex: colDef.col + 1
        },
        cell: {
          userEnteredFormat: cellFormat
        },
        fields: `userEnteredFormat(${colDef.format ? 'numberFormat,' : ''}${colDef.wrap ? 'wrapStrategy,' : ''}horizontalAlignment,verticalAlignment)`
      }
    });
  }

  // 5. Auto resize column widths for columns A to K
  requests.push({
    autoResizeDimensions: {
      dimensions: {
        sheetId: sheetId,
        dimension: "COLUMNS",
        startIndex: 0,
        endIndex: 11
      }
    }
  });

  await sheets.spreadsheets.batchUpdate({
    spreadsheetId: SPREADSHEET_ID,
    requestBody: { requests }
  });
}

async function readRows(sheetName) {
  const { updateAgentAction } = require("../core/logger");
  updateAgentAction("📄 Sheets yangilanmoqda");
  if (!isConfigured()) {
    return mockRows();
  }
  const sheets = await getSheetsClient();
  const actualSheetName = await getResolvedSheetName(sheets, SPREADSHEET_ID, sheetName);
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: SPREADSHEET_ID,
    range: `'${actualSheetName}'!A4:K`,
  });
  const rows = res.data.values || [];
  return rows.map((row, idx) => {
    const obj = { _rowIndex: idx + 4 };
    COLUMNS.forEach((col, i) => (obj[col] = row[i] ? row[i].trim() : ""));
    return obj;
  });
}

async function readDebtRows() {
  const sheetName = getQarzdorlikSheetName();
  return readRows(sheetName);
}

async function updateReminderCount(rowIndex, updates) {
  console.log(`[GoogleSheets Client] Eslatma yozilmadi (baza orqali boshqariladi): row=${rowIndex}`, updates);
  return;
}

async function appendRow(sheetName, orderData, clearFirst = false) {
  const { updateAgentAction } = require("../core/logger");
  updateAgentAction("📄 Sheets yangilanmoqda");
  if (!isConfigured()) {
    console.log("[MOCK] Sheets yangi qator append qilindi:", orderData);
    return 999;
  }
  
  const sheets = await getSheetsClient();
  const actualSheetName = await getResolvedSheetName(sheets, SPREADSHEET_ID, sheetName);

  if (clearFirst) {
    try {
      await sheets.spreadsheets.values.clear({
        spreadsheetId: SPREADSHEET_ID,
        range: `'${actualSheetName}'!A4:K1000`,
      });
      console.log(`[GoogleSheets] Varag'i A4:K1000 tozalandi: ${actualSheetName}`);
    } catch (clearErr) {
      console.warn("Jadvalni tozalashda xatolik:", clearErr.message);
    }
  }
  
  // 1. Sarlavhalar borligini tekshiramiz
  try {
    const headerRes = await sheets.spreadsheets.values.get({
      spreadsheetId: SPREADSHEET_ID,
      range: `'${actualSheetName}'!A3:K3`,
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
        range: `'${actualSheetName}'!A3:K3`,
        valueInputOption: "RAW",
        requestBody: {
          values: [headers]
        }
      });
    }
  } catch (err) {
    console.warn("Sarlavhalarni tekshirishda xato:", err.message);
  }

  // 2. Oxirgi ID ni aniqlaymiz
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: SPREADSHEET_ID,
    range: `'${actualSheetName}'!A4:K`,
  });
  
  const rawRows = res.data.values || [];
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

  // Jami summani son ko'rinishida yozish
  let parsedSum = orderData.jamiSumma;
  if (typeof parsedSum === "string") {
    parsedSum = parsedSum.replace(/so['`’‘]m|som|sum|[\s,.]/gi, "");
    const parsedNum = parseFloat(parsedSum);
    if (!isNaN(parsedNum)) {
      parsedSum = parsedNum;
    }
  }

  // 3. Qator ma'lumotlarini yig'amiz
  const newRow = [
    nextIdNum,                          // A: №
    orderData.sana || "",               // B: Sana
    orderData.ism || "",                // C: Mijoz Ismi
    orderData.telefon || "",            // D: Telefon
    orderData.shahar || "",             // E: Shahar
    parsedSum || "",                    // F: Jami Summa
    orderData.mahsulot || "",           // G: Mahsulot
    orderData.holat || "yangi",         // H: Holati
    orderData.tolovHolati || "",        // I: Oxirgi Aloqa / tolovHolati
    orderData.keyingiTolovSanasi || "", // J: Muddati (Qayta chiqish)
    orderData.masulMenejer || ""        // K: Mas'ul menejer
  ];

  // 4. Ma'lumotlarni yozamiz
  const targetRowIndex = validRows.length + 4;
  const targetRange = `'${actualSheetName}'!A${targetRowIndex}:K${targetRowIndex}`;

  await sheets.spreadsheets.values.update({
    spreadsheetId: SPREADSHEET_ID,
    range: targetRange,
    valueInputOption: "USER_ENTERED",
    requestBody: {
      values: [newRow]
    }
  });

  // 5. Jadvalni chiroyli formatlaymiz
  try {
    await formatSheet(actualSheetName);
  } catch (fmtErr) {
    console.warn("Jadvalni formatlashda xatolik:", fmtErr.message);
  }

  return nextIdNum;
}

async function appendDebtRow(orderData, clearFirst = false) {
  const sheetName = getOrdersSheetName();
  return appendRow(sheetName, orderData, clearFirst);
}

async function deleteRow(sheetName, id) {
  if (!isConfigured()) return false;
  const sheets = await getSheetsClient();
  const actualSheetName = await getResolvedSheetName(sheets, SPREADSHEET_ID, sheetName);
  const rows = await readRows(actualSheetName);
  
  const targetRow = rows.find(r => r.mijozId && r.mijozId.toString().trim() === id.toString().trim());
  if (!targetRow) {
    throw new Error(`ID ${id} bo'lgan qator "${actualSheetName}" jadvalidan topilmadi.`);
  }

  const rowIndex = targetRow._rowIndex;
  const sheetId = await getSheetId(sheets, SPREADSHEET_ID, actualSheetName);

  await sheets.spreadsheets.batchUpdate({
    spreadsheetId: SPREADSHEET_ID,
    requestBody: {
      requests: [
        {
          deleteDimension: {
            range: {
              sheetId: sheetId,
              dimension: "ROWS",
              startIndex: rowIndex - 1,
              endIndex: rowIndex
            }
          }
        }
      ]
    }
  });

  try {
    await formatSheet(actualSheetName);
  } catch (fmtErr) {
    console.warn("Jadvalni formatlashda xatolik:", fmtErr.message);
  }

  return true;
}

async function updateRow(sheetName, id, updates) {
  if (!isConfigured()) return false;
  const sheets = await getSheetsClient();
  const actualSheetName = await getResolvedSheetName(sheets, SPREADSHEET_ID, sheetName);
  const rows = await readRows(actualSheetName);

  const targetRow = rows.find(r => r.mijozId && r.mijozId.toString().trim() === id.toString().trim());
  if (!targetRow) {
    throw new Error(`ID ${id} bo'lgan qator "${actualSheetName}" jadvalidan topilmadi.`);
  }

  const rowIndex = targetRow._rowIndex;
  const updatedRowData = { ...targetRow, ...updates };

  if (updates.jamiSumma) {
    let parsedSum = updates.jamiSumma;
    if (typeof parsedSum === "string") {
      parsedSum = parsedSum.replace(/so['`’‘]m|som|sum|[\s,.]/gi, "");
      const parsedNum = parseFloat(parsedSum);
      if (!isNaN(parsedNum)) {
        updatedRowData.jamiSumma = parsedNum;
      }
    }
  }

  const newRowArray = [
    updatedRowData.mijozId || id,
    updatedRowData.sana || "",
    updatedRowData.ism || "",
    updatedRowData.telefon || "",
    updatedRowData.shahar || "",
    updatedRowData.jamiSumma || "",
    updatedRowData.mahsulot || "",
    updatedRowData.holat || "yangi",
    updatedRowData.tolovHolati || "",
    updatedRowData.keyingiTolovSanasi || "",
    updatedRowData.masulMenejer || ""
  ];

  await sheets.spreadsheets.values.update({
    spreadsheetId: SPREADSHEET_ID,
    range: `'${actualSheetName}'!A${rowIndex}:K${rowIndex}`,
    valueInputOption: "USER_ENTERED",
    requestBody: {
      values: [newRowArray]
    }
  });

  try {
    await formatSheet(actualSheetName);
  } catch (fmtErr) {
    console.warn("Jadvalni formatlashda xatolik:", fmtErr.message);
  }

  return true;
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

module.exports = {
  readDebtRows,
  updateReminderCount,
  appendDebtRow,
  isConfigured,
  readRows,
  appendRow,
  deleteRow,
  updateRow,
  formatSheet,
  getQarzdorlikSheetName,
  getOrdersSheetName
};
