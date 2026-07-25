require('dotenv').config();
const { google } = require('googleapis');
const fs = require('fs');
const path = require('path');

const SPREADSHEET_ID = process.env.GOOGLE_SHEETS_SPREADSHEET_ID || "18Orh4kBqjvsJoZ9avRwBHjuiN2AQYHlascyKg60g_J8";
const CREDENTIALS_PATH = process.env.GOOGLE_SHEETS_CREDENTIALS_JSON || "./credentials/google-service-account.json";
const CREDENTIALS_JSON_STRING = process.env.GOOGLE_SHEETS_CREDENTIALS_JSON_STRING;

async function main() {
  console.log("🔍 Google Sheets Ulanishini tekshirish...");
  console.log("Spreadsheet ID:", SPREADSHEET_ID);

  const authConfig = {
    scopes: ["https://www.googleapis.com/auth/spreadsheets"],
  };

  if (CREDENTIALS_JSON_STRING) {
    console.log("✅ GOOGLE_SHEETS_CREDENTIALS_JSON_STRING aniqlandi.");
    authConfig.credentials = JSON.parse(CREDENTIALS_JSON_STRING);
  } else {
    console.log("📁 Kalit fayl yo'li:", CREDENTIALS_PATH);
    if (!fs.existsSync(CREDENTIALS_PATH)) {
      console.error("❌ Kalit fayl topilmadi! Yo'lni tekshiring.");
      return;
    }
    authConfig.keyFile = CREDENTIALS_PATH;
  }

  try {
    const auth = new google.auth.GoogleAuth(authConfig);
    const sheets = google.sheets({ version: "v4", auth });

    console.log("🌐 Google API'ga so'rov yuborilmoqda...");
    const metadata = await sheets.spreadsheets.get({
      spreadsheetId: SPREADSHEET_ID
    });

    console.log("✅ Ulanish muvaffaqiyatli!");
    console.log("Jadval sarlavhasi (Title):", metadata.data.properties.title);
    console.log("Mavjud varaqlar (Sheet Tabs):");
    metadata.data.sheets.forEach(sheet => {
      console.log(` • "${sheet.properties.title}" (ID: ${sheet.properties.sheetId})`);
    });
  } catch (err) {
    console.error("❌ Xatolik yuz berdi:", err.message);
    if (err.message.includes("permission") || err.message.includes("caller does not have")) {
      console.error("\n⚠️  Tavsiya: Google Jadval sozlamalariga kirib, service account emailini ('Share' / 'Поделиться' orqali) 'Editor' yoki 'Viewer' sifatida qo'shing.");
    }
  }
}

main();
