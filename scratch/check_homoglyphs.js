require('dotenv').config();
const { google } = require('googleapis');

const SPREADSHEET_ID = process.env.GOOGLE_SHEETS_SPREADSHEET_ID;
const CREDENTIALS_PATH = process.env.GOOGLE_SHEETS_CREDENTIALS_JSON;

async function main() {
  const auth = new google.auth.GoogleAuth({
    keyFile: CREDENTIALS_PATH,
    scopes: ["https://www.googleapis.com/auth/spreadsheets"],
  });
  const sheets = google.sheets({ version: "v4", auth });

  const meta = await sheets.spreadsheets.get({ spreadsheetId: SPREADSHEET_ID });
  const apiName = meta.data.sheets[0].properties.title;

  const envName = process.env.GOOGLE_SHEETS_RANGE;

  console.log("API name:", JSON.stringify(apiName));
  console.log("API char codes:", [...apiName].map(c => c.charCodeAt(0)));

  console.log("ENV range:", JSON.stringify(envName));
  console.log("ENV char codes:", [...envName].map(c => c.charCodeAt(0)));
}
main();
