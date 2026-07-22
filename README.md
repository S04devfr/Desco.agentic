# Hunter AI — Agentlar Ofisi

Desco Premium + The CHOY uchun 7-agentli avtonom AI biznes-boshqaruv tizimi.

## Tizimdagi 7 agent

| # | Agent | Turi | Trigger |
|---|---|---|---|
| 1 | Instagram DM Agent | Real-time | Har yangi DM (webhook) |
| 2 | Qarzdorlik Agent | Kunlik | Cron — har kuni 09:30 |
| 3 | Dizayner Agent | On-demand | HTTP so'rov orqali |
| 4 | Supervayzer Agent | Davriy | Cron — har 4 soatda |
| 5 | Trener Agent | Event-driven | Supervayzer tugagach avtomatik |
| 6 | Rivojlantirish Agent | Haftalik | Cron — har dushanba 08:00 |
| 7 | CEO Agent | Kunlik | Cron — har kuni 09:00 |

Har bir agentning to'liq system prompti va mantig'i loyihaning boshlang'ich spetsifikatsiyasidan (`Hunter_AI_Agent_Ofisi_TOLIQ_Arxitektura_v2.md`) olingan — kodda o'zgartirilmagan holda joylashtirilgan.

## 1. O'rnatish

```bash
npm install
cp .env.example .env
# .env faylini to'ldiring (pastga qarang)
```

## 2. `.env` to'ldirish — nima kerak, qayerdan olinadi

| O'zgaruvchi | Qayerdan olinadi |
|---|---|
| `ANTHROPIC_API_KEY` | console.anthropic.com |
| `DATABASE_URL` | Supabase/Railway PostgreSQL — CRM bazasidan **alohida schema** tavsiya etiladi |
| `DESCO_CRM_API_URL`, `DESCO_CRM_SERVICE_TOKEN` | Mavjud Desco CRM'da yangi, faqat READ+lead-WRITE huquqli service token yarating |
| `TELEGRAM_BOT_TOKEN_QARZDORLIK`, `TELEGRAM_BOT_TOKEN_TRENER` | @BotFather orqali 2 ta alohida bot yarating (mijozga va menejerga yozadigan botlar bir xil bo'lmasligi tavsiya etiladi) |
| `GOOGLE_SHEETS_*` | Google Cloud Console'da service account yarating, JSON kalitni yuklab oling, spreadsheet'ni shu accountga "Editor" sifatida ulashing |
| `INSTAGRAM_META_*` | Meta for Developers — App yarating, Instagram Messaging mahsulotini yoqing (Dilnoza uchun ishlatgan App'ingizdan foydalanishingiz mumkin) |

**Muhim:** hech bir integratsiya ulanmagan bo'lsa ham, tizim ishga tushadi — har bir integratsiya klienti (`src/integrations/*`) kredensial yo'q bo'lsa avtomatik **MOCK rejimga** o'tadi va konsolga nima qilinishi kerakligini chiqaradi. Bu — real ma'lumotsiz ham butun zanjirni sinab ko'rish imkonini beradi.

## 3. Ma'lumotlar bazasi

```bash
npx prisma generate
npx prisma migrate dev --name init
```

> Eslatma: agar tarmog'ingiz `binaries.prisma.sh` domenini bloklasa (ba'zi cheklangan tarmoq muhitlarida bo'lgani kabi), Prisma engine yuklab bo'lmaydi. Railway/oddiy server muhitida bu muammo bo'lmaydi.

## 4. Xodimlarni qo'shish (StaffContact)

Trener va Qarzdorlik agentlari xodim ismini (masalan "Aziz") Telegram chat_id'ga aylantirib, aynan o'sha odamga xabar yuboradi. Buning uchun har bir menejerni oldindan qo'shib qo'ying:

```bash
# 1. Menejer @userinfobot ga Telegram'da /start yozadi, u chat_id'ni qaytaradi.
# 2. Shu chat_id bilan qo'shing:
node scripts/seedStaff.js "Aziz" sotuv_menejeri 123456789
node scripts/seedStaff.js "Diyor" sotuv_menejeri 987654321
node scripts/seedStaff.js "Texnik jamoa" texnik_jamoa 555555555
```

Google Sheets'dagi `mas'ul_menejer` ustunidagi ism va bu yerdagi `displayName` **aynan bir xil** yozilishi kerak (masalan ikkalasida ham "Aziz").

## 5. Ishga tushirish

```bash
npm run dev
```

Dev rejimida cron avtomatik yoqilmaydi — agentlarni qo'lda sinash uchun:

```bash
# Faqat natijani ko'rish, DB'ga yozmasdan/xabar yubormasdan:
curl -X POST "http://localhost:8787/agents/manual/supervayzer?dryRun=true"
curl -X POST "http://localhost:8787/agents/manual/trener?dryRun=true"
curl -X POST "http://localhost:8787/agents/manual/qarzdorlik?dryRun=true"
curl -X POST "http://localhost:8787/agents/manual/rivojlantirish?dryRun=true"
curl -X POST "http://localhost:8787/agents/manual/ceo?dryRun=true"

# Dizayner Agent:
curl -X POST http://localhost:8787/agents/dizayner/generate \
  -H "Content-Type: application/json" \
  -d '{"requestText":"Yangi massaj kreslo uchun chegirma posti","brand":"desco_premium"}'
```

Production'da (`NODE_ENV=production`) barcha cron'lar avtomatik yoqiladi.

## 6. Test

```bash
npm test
```

Qarzdorlik Agent'ning bosqich hisoblash mantig'i (`calcStage`) uchun 7 ta unit test bor — bu eng nozik logika, chunki u qaysi mijozga qachon eslatma yuborilishini belgilaydi.

## 7. Deploy (Railway)

1. Railway'da yangi service yarating (`hunter-ai-production`), shu repo'ni ulang.
2. `.env`dagi barcha o'zgaruvchilarni Railway "Variables" bo'limiga qo'shing, `NODE_ENV=production` qiling.
3. Build command: `npm install && npx prisma generate`
4. Start command: `npm run dev` (yoki `node src/server.js`)
5. Deploy'dan keyin `npx prisma migrate deploy`ni Railway shell orqali bir marta ishga tushiring.

## 8. Yangi agent qo'shish (5 qadam)

1. `src/agents/<yangi_agent>/` papkasi yarating.
2. `<agent>.prompt.js` — system promptni yozing.
3. `<agent>.service.js` — `callClaude()` va `withAgentLog()` orqali mantiqni yozing (mavjud agentlardan nusxa oling — barchasi bir xil patternda).
4. Agar davriy bo'lsa — `<agent>.cron.js` yozib, `server.js`ga qo'shing. Agar HTTP orqali chaqirilsa — `webhooks.routes.js`ga route qo'shing.
5. `prisma/schema.prisma`ga kerakli model qo'shib, migratsiya qiling.

## 9. Xavfsizlik eslatmalari

- Qarzdorlik Agent'ning har bir xabari yuborilishidan oldin `qarzdorlik.guard.js` orqali tahdid-so'z filtridan o'tadi — bu promptdan mustaqil, qo'shimcha himoya qatlami.
- Telefon raqamlari Supervayzer/log darajasida `maskPhone()` bilan maskalanadi.
- Har bir agent chaqiruvi (muvaffaqiyatli ham, xato ham) `AgentLog` jadvaliga yoziladi — hech narsa "jim" yo'qolmaydi.
