require('dotenv').config();
const { readRows, appendRow, updateRow, deleteRow, formatSheet } = require("../src/integrations/googleSheets.client");

async function main() {
  console.log("🚀 Google Sheets CRUD va Formatlash testini boshlaymiz...");

  const sheetName = "Buyurtmalar";

  try {
    // 1. Dastlabki o'qish
    console.log("\n1. Jadvalni o'qimoqdamiz...");
    const initialRows = await readRows(sheetName);
    console.log(`Jadvalda jami ${initialRows.length} ta ma'lumot qatori mavjud.`);
    if (initialRows.length > 0) {
      console.log("Birinchi qator namunasi:", initialRows[0]);
    }

    // 2. Qator qo'shish testini bajaramiz
    console.log("\n2. Yangi qator qo'shishni test qilamiz...");
    const testOrder = {
      sana: "25.07.2026",
      ism: "Test Mirabbos",
      telefon: "+998991234567",
      shahar: "Samarqand",
      jamiSumma: "12500000",
      mahsulot: "Massa Pro Max",
      holat: "yangi",
      keyingiTolovSanasi: "25.08.2026"
    };
    
    const newId = await appendRow(sheetName, testOrder);
    console.log(`✅ Yangi qator qo'shildi! Yangi ID (№): M-${newId}`);

    // 3. Tahrirlash testini bajaramiz
    console.log(`\n3. Yangi qo'shilgan M-${newId} qatorini tahrirlash...`);
    const updates = {
      telefon: "+998909876543",
      jamiSumma: "13000000"
    };
    await updateRow(sheetName, newId, updates);
    console.log(`✅ M-${newId} qatori muvaffaqiyatli tahrirlandi.`);

    // 4. Qatorni o'qib tekshiramiz
    console.log("\n4. O'zgarishlarni tekshirish uchun qayta o'qiymiz...");
    const currentRows = await readRows(sheetName);
    const updatedRow = currentRows.find(r => r.mijozId && r.mijozId.toString() === newId.toString());
    console.log("O'zgartirilgan qator:", updatedRow);

    // 5. O'chirish testini bajaramiz
    console.log(`\n5. Yangi qo'shilgan M-${newId} qatorini o'chiramiz...`);
    await deleteRow(sheetName, newId);
    console.log(`✅ M-${newId} qatori muvaffaqiyatli o'chirildi va jadval qayta formatlandi.`);

  } catch (err) {
    console.error("❌ Test jarayonida xatolik:", err.message);
  }
}

main();
