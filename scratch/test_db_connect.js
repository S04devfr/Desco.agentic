const { PrismaClient } = require('@prisma/client');
require('dotenv').config();

const prisma = new PrismaClient();

async function main() {
  console.log("⏳ Supabase bazasiga ulanish tekshirilmoqda...");
  try {
    const staffCount = await prisma.staffContact.count();
    console.log(`✅ Ulanish muvaffaqiyatli! Bazada ${staffCount} ta xodim bor.`);
    
    const activeStaff = await prisma.staffContact.findMany();
    console.log("Xodimlar ro'yxati:");
    activeStaff.forEach(s => {
      console.log(` - ${s.displayName} (${s.role})`);
    });
  } catch (err) {
    console.error("❌ Baza bilan ulanishda xatolik:", err.message);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch(err => console.error(err));
