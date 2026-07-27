const TelegramBot = require("node-telegram-bot-api");
const { prisma } = require("../core/prisma");
const { callClaude } = require("../core/claudeClient");
const { runSupervayzer } = require("../agents/supervayzer/supervayzer.service");
const { runTrener } = require("../agents/trener/trener.service");
const { runQarzdorlik } = require("../agents/qarzdorlik/qarzdorlik.service");
const { runRivojlantirish } = require("../agents/rivojlantirish/rivojlantirish.service");
const { runCeo } = require("../agents/ceo/ceo.service");
const { resolveChatId, listActiveStaff } = require("../core/staffDirectory");

const BOT_TOKEN_TRENER = (process.env.TELEGRAM_BOT_TOKEN_TRENER || process.env.BOT_TOKEN_TRENER) ? (process.env.TELEGRAM_BOT_TOKEN_TRENER || process.env.BOT_TOKEN_TRENER).trim() : undefined;
const BOT_TOKEN_QARZDORLIK = (process.env.TELEGRAM_BOT_TOKEN_QARZDORLIK || process.env.BOT_TOKEN_QARZDORLIK) ? (process.env.TELEGRAM_BOT_TOKEN_QARZDORLIK || process.env.BOT_TOKEN_QARZDORLIK).trim() : undefined;
const BOT_TOKEN_DIZAYNER = (process.env.TELEGRAM_BOT_TOKEN_DIZAYNER || process.env.BOT_TOKEN_DIZAYNER) ? (process.env.TELEGRAM_BOT_TOKEN_DIZAYNER || process.env.BOT_TOKEN_DIZAYNER).trim() : undefined;
const CEO_PASSWORD = process.env.CEO_BOT_PASSWORD || process.env.CEO_PASSWORD || "hunter123";
let verifiedCeoChatId = process.env.TELEGRAM_CHAT_ID_CEO_REPORT || process.env.CEO_CHAT_ID || process.env.TELEGRAM_CHAT_ID_CEO || null;

let bot = null;
const pendingOrders = {};
const STARTUP_TIME = Math.floor(Date.now() / 1000);

function initTelegramBot() {
  let trainerStarted = false;
  let debtorStarted = false;
  let designerStarted = false;

  if (BOT_TOKEN_TRENER) {
    const trainerBot = new TelegramBot(BOT_TOKEN_TRENER);
    trainerBot.deleteWebHook().then(() => {
      trainerBot.startPolling();
      setupBotHandlers(trainerBot, "Trener_Bot");
      bot = trainerBot;
      trainerStarted = true;
      console.log("[TelegramBot] Trener bot polling faollashtirildi.");
    }).catch(err => {
      console.warn("[TelegramBot - Trener] Webhook o'chirishda ogohlantirish:", err.message);
      trainerBot.startPolling();
      setupBotHandlers(trainerBot, "Trener_Bot");
    });
  }

  if (BOT_TOKEN_QARZDORLIK) {
    const debtorBot = new TelegramBot(BOT_TOKEN_QARZDORLIK);
    debtorBot.deleteWebHook().then(() => {
      debtorBot.startPolling();
      setupBotHandlers(debtorBot, "Qarzdorlik_Bot");
      if (!bot) bot = debtorBot;
      debtorStarted = true;
      console.log("[TelegramBot] Qarzdorlik bot polling faollashtirildi.");
    }).catch(err => {
      console.warn("[TelegramBot - Qarzdorlik] Webhook o'chirishda ogohlantirish:", err.message);
      debtorBot.startPolling();
      setupBotHandlers(debtorBot, "Qarzdorlik_Bot");
    });
  }

  if (BOT_TOKEN_DIZAYNER) {
    const designerBot = new TelegramBot(BOT_TOKEN_DIZAYNER);
    designerBot.deleteWebHook().then(() => {
      designerBot.startPolling();
      setupBotHandlers(designerBot, "Dizayner_Bot");
      if (!bot) bot = designerBot;
      designerStarted = true;
      console.log("[TelegramBot] Dizayner bot polling faollashtirildi.");
    }).catch(err => {
      console.warn("[TelegramBot - Dizayner] Webhook o'chirishda ogohlantirish:", err.message);
      designerBot.startPolling();
      setupBotHandlers(designerBot, "Dizayner_Bot");
    });
  }

  if (!BOT_TOKEN_TRENER && !BOT_TOKEN_QARZDORLIK && !BOT_TOKEN_DIZAYNER) {
    console.log("[TelegramBot] Hech qanday bot tokeni aniqlanmadi (TRENER, QARZDORLIK yoki DIZAYNER).");
  }
  
  return bot;
}

function setupBotHandlers(botInstance, botName) {
  let botMe = null;
  botInstance.getMe().then((me) => {
    botMe = me;
  }).catch((err) => {
    console.error(`[TelegramBot - ${botName}] getMe xatoligi:`, err.message);
  });

  botInstance.on("polling_error", (err) => {
    console.warn(`[TelegramBot Polling Error - ${botName}]: ${err.message}`);
  });

  botInstance.on("channel_post", async (msg) => {
    if (msg.date && msg.date < STARTUP_TIME - 10) {
      return; // Ignore historical/queued messages delivered on start
    }
    const chatId = msg.chat.id.toString();
    const text = msg.text ? msg.text.trim() : "";
    if (text) {
      try {
        await prisma.groupMessage.create({
          data: {
            chatId,
            chatTitle: msg.chat.title || "Kanal",
            sender: "Kanal",
            text,
          }
        });
      } catch (err) {
        console.error(`[TelegramBot - ${botName}] Kanal xabarini saqlashda xato:`, err.message);
      }
    }
  });

  botInstance.on("message", async (msg) => {
    if (msg.date && msg.date < STARTUP_TIME - 10) {
      return; // Ignore historical/queued messages delivered on start
    }
    const chatId = msg.chat.id.toString();
    const isGroup = msg.chat.type === "group" || msg.chat.type === "supergroup";
    const text = msg.text ? msg.text.trim() : (msg.caption ? msg.caption.trim() : "");
    const hasPhoto = msg.photo && msg.photo.length > 0;

    // 1. Dizayn/Reklama rasmi yaratish bo'yicha so'rovlar (faqat Trener botda)
    if (hasPhoto && botName === "Trener_Bot" && text) {
      const lowerText = text.toLowerCase();
      const isDesignRequest = lowerText.includes("reklama") || 
                              lowerText.includes("rasm") || 
                              lowerText.includes("dizayn") || 
                              lowerText.includes("logo") || 
                              lowerText.includes("yasab") || 
                              lowerText.includes("yarat");

      if (isDesignRequest) {
        const statusMsg = await botInstance.sendMessage(chatId, "🎨 <b>Mahsulot rasmi tahlil qilinmoqda va yangi reklama konsepsiyasi DALL-E 3 orqali yaratilmoqda...</b>", {
          parse_mode: "HTML",
          reply_to_message_id: msg.message_id
        });
        await botInstance.sendChatAction(chatId, "upload_photo");

        try {
          const photoItem = msg.photo[msg.photo.length - 1]; // eng katta rasm
          const fileLink = await botInstance.getFileLink(photoItem.file_id);

          // Rasm va matnni GPT-4o Vision orqali tahlil qilib prompt olamiz
          const prompt = await analyzeImageAndCreateDallePrompt(fileLink, text);
          console.log(`[Dizayner Agent] DALL-E Prompt: ${prompt}`);

          // DALL-E orqali yangi rasm generatsiya qilamiz
          const generatedImageUrl = await generateDalleImage(prompt);

          // Foydalanuvchiga javob tariqasida yuboramiz
          await botInstance.sendPhoto(chatId, generatedImageUrl, {
            caption: `🎨 <b>Dizayner Agentdan Reklama Tasviri:</b>\n\n📌 <b>DALL-E 3 Prompt:</b> <i>${prompt.slice(0, 800)}</i>`,
            parse_mode: "HTML",
            reply_to_message_id: msg.message_id
          });

          await botInstance.deleteMessage(chatId, statusMsg.message_id).catch(() => {});
        } catch (err) {
          console.error("[Dizayner Agent Rasm Xatosi]", err);
          await botInstance.editMessageText(`❌ Reklama tasvirini yaratishda xatolik yuz berdi: ${err.message}`, {
            chat_id: chatId,
            message_id: statusMsg.message_id
          });
        }
        return;
      }
    }

    // Guruh xabarlarini bazada indekslash
    if (isGroup && text) {
      try {
        await prisma.groupMessage.create({
          data: {
            chatId,
            chatTitle: msg.chat.title || "Guruh",
            sender: msg.from ? (msg.from.username || msg.from.first_name) : "Noma'lum",
            text,
          }
        });

        const isOfficeGroup = msg.chat.title === "Desco-agent office";
        let fallbackUsername = "descomenejer_bot";
        if (botName === "Qarzdorlik_Bot") fallbackUsername = "desco_hisobchi_bot";
        else if (botName === "Trener_Bot") fallbackUsername = "desco_trener_bot";
        else if (botName === "Dizayner_Bot") fallbackUsername = "descodesign_bot";

        const botUsername = botMe ? botMe.username : fallbackUsername;

        const isMentioned = text.includes(`@${botUsername}`) || 
                            (msg.reply_to_message && msg.reply_to_message.from && 
                             (msg.reply_to_message.from.id === (botMe ? botMe.id : null) || 
                              msg.reply_to_message.from.username === botUsername));

        let processed = false;

        if (isOfficeGroup) {
          if (isSheetActionMessage(botName, text, msg)) {
            processed = true;
            const replyText = msg.reply_to_message ? (msg.reply_to_message.text || msg.reply_to_message.caption || "") : "";
            await processOfficeGroupSheetAction(botInstance, chatId, msg, text, replyText);
          }
        } else {
          // Boshqa guruhlarda (Menejerlar/Buyurtmalar guruhi) buyurtmani tahlil qilamiz
          const lowerText = text.toLowerCase();
          const hasOrderKeyword = lowerText.includes("заказ") || lowerText.includes("zakaz") || lowerText.includes("buyurtma");
          const hasPhone = /\b\d{9,12}\b/.test(text.replace(/[\s+-]/g, ""));
          const hasSum = lowerText.includes("jami") || lowerText.includes("jami") || lowerText.includes("сум") || lowerText.includes("som") || /000/.test(text);

          if (hasOrderKeyword || (hasPhone && hasSum)) {
            console.log(`[TelegramBot - ${botName}] Guruhda buyurtmaga o'xshash xabar aniqlandi. Tahlil qilinmoqda...`);
            const { parseOrderText } = require("../agents/orderParser/orderParser.service");
            const orderData = await parseOrderText(text);

            if (orderData && orderData.is_order) {
              orderData.masulMenejer = msg.from ? (msg.from.first_name || msg.from.username) : "Guruh";

              // Asosiy office guruhini aniqlaymiz
              let officeId = null;
              const msgFromDb = await prisma.groupMessage.findFirst({
                where: { chatTitle: "Desco-agent office" },
                orderBy: { createdAt: "desc" }
              });
              if (msgFromDb) {
                officeId = msgFromDb.chatId;
              }

              if (officeId) {
                const textToShow = `📦 <b>Yangi Buyurtma Keldi (Tasdiqlash kutilmoqda):</b>\n\n` +
                                   `👤 <b>Mijoz:</b> ${orderData.ism}\n` +
                                   `📞 <b>Telefon:</b> ${orderData.telefon}\n` +
                                   `📍 <b>Shahar:</b> ${orderData.shahar}\n` +
                                   `💰 <b>Summa:</b> ${orderData.jamiSumma} so'm\n` +
                                   `📦 <b>Mahsulot:</b> ${orderData.mahsulot}\n` +
                                   `⏳ <b>Muddati:</b> ${orderData.keyingiTolovSanasi}\n\n` +
                                   `<i>Ushbu buyurtmani Google Sheets-ga qo'shish uchun ushbu xabarga reply qilib <b>"qosh"</b> deb yozing.</i>`;

                const sentMsg = await botInstance.sendMessage(officeId, textToShow, { parse_mode: "HTML" });
                pendingOrders[sentMsg.message_id] = orderData;

                await botInstance.sendMessage(chatId, "📥 Buyurtma tahlil qilindi va tasdiqlash uchun Asosiy Office guruhiga yuborildi.", {
                  reply_to_message_id: msg.message_id
                });
              } else {
                // Agar office guruhi aniqlanmagan bo'lsa, to'g'ridan-to'g'ri Sheets-ga yozib qo'ya qoladi (fallback)
                const { appendDebtRow } = require("./googleSheets.client");
                try {
                  const newId = await appendDebtRow(orderData);
                  await botInstance.sendMessage(chatId, `✅ <b>Buyurtma Google Sheets-ga qo'shildi (M-${newId})</b>`, {
                    reply_to_message_id: msg.message_id
                  });
                } catch (err) {
                  await botInstance.sendMessage(chatId, `❌ Google Sheets-ga yozishda xatolik: ${err.message}`, {
                    reply_to_message_id: msg.message_id
                  });
                }
              }
              processed = true;
            }
          }
        }

        if (!processed && isMentioned) {
          // Tag matnidan bot nomini olib tashlaymiz
          const cleanText = text.replace(new RegExp(`@${botUsername}`, "gi"), "").trim();
          
          // Salomlashish so'zlarini tekshiramiz (kichik salom-alik xabarlar)
          const lowerClean = cleanText.toLowerCase();
          const isJustGreeting = !cleanText || 
                                 lowerClean === "salom" || 
                                 lowerClean === "qales" || 
                                 lowerClean === "assalomu alaykum" || 
                                 lowerClean === "salom bot" ||
                                 lowerClean === "hi" || 
                                 lowerClean === "hello";

          if (isJustGreeting) {
            let replyText = "";
            if (botName === "Qarzdorlik_Bot") {
              replyText = `💰 <b>Assalomu alaykum! Men Qarzdorlik va Nasiya boshqaruvi botiman.</b> 🏢\n\n` +
                          `Google Sheets jadvalimizdagi qarzdorlarni va to'lov muddatlarini 24/7 rejimida to'liq nazorat qilib boraman.\n` +
                          `Jami qarzlarni bilish yoki kechikkanlar haqida ma'lumot olish uchun menga savol bering! 🤝`;
            } else if (botName === "Trener_Bot") {
              replyText = `🧠 <b>Assalomu alaykum! Men xodimlar treneriman.</b> 🏢\n\n` +
                          `Desco menejerlarining sotuv mahorati va skriptlarini o'rgatuvchi AI murabbiyingizman.\n` +
                          `Sotuv skriptlarini mashq qilish yoki savollaringizni berish uchun menga murojaat qiling! 🤝`;
            } else if (botName === "Dizayner_Bot") {
              replyText = `🎨 <b>Assalomu alaykum! Men ijodiy Dizayner Agentman.</b> 🏢\n\n` +
                          `Sizga reklama matnlari, story g'oyalari va premium AI tasvirlarini (banner/logo) chizib beraman!\n` +
                          `Rasm yaratish uchun so'rovingizni yozib yuboring! 🤝`;
            } else {
              replyText = `Assalomu alaykum! Men Desco AI jamoasining yordamchi agentiman. 🤝`;
            }
            
            await botInstance.sendMessage(chatId, replyText, {
              parse_mode: "HTML",
              reply_to_message_id: msg.message_id
            });
          } else {
            const isTextDesignRequest = (lowerClean.includes("rasm") || 
                                         lowerClean.includes("logo") || 
                                         lowerClean.includes("dizayn") || 
                                         lowerClean.includes("tasvir") || 
                                         lowerClean.includes("chiz") ||
                                         lowerClean.includes("picture") ||
                                         lowerClean.includes("image")) && 
                                        (lowerClean.includes("yarat") || 
                                         lowerClean.includes("chiz") || 
                                         lowerClean.includes("yasab") || 
                                         lowerClean.includes("generate") || 
                                         lowerClean.includes("create") ||
                                         lowerClean.includes("qilib ber"));

            const isTrainingRequest = lowerClean.includes("trening") || 
                                      lowerClean.includes("o'qit") || 
                                      lowerClean.includes("oqit") || 
                                      lowerClean.includes("imtihon") || 
                                      lowerClean.includes("savol-javob") ||
                                      lowerClean.includes("skript") ||
                                      lowerClean.includes("mashq");

            const isFinanceRequest = lowerClean.includes("sheets") || 
                                     lowerClean.includes("zakaz") || 
                                     lowerClean.includes("hisobot") || 
                                     lowerClean.includes("qarzdor") || 
                                     lowerClean.includes("moliya") ||
                                     lowerClean.includes("to'lov") ||
                                     lowerClean.includes("tolov") ||
                                     lowerClean.includes("jadval");

            if (botName === "Qarzdorlik_Bot") {
              if (isTextDesignRequest) {
                await botInstance.sendMessage(chatId, `🎨 <b>Men moliyaviy hisobchi agentman!</b>\n\nDizayn, reklama matnlari va rasmlar yaratish uchun iltimos <b>Dizayner Agent</b> botiga murojaat qiling (yoki u ishlaydigan guruhda so'rang).`, {
                  parse_mode: "HTML",
                  reply_to_message_id: msg.message_id
                });
                return;
              }
              if (isTrainingRequest) {
                await botInstance.sendMessage(chatId, `🧠 <b>Men moliyaviy hisobchi agentman!</b>\n\nMenejerlarni o'qitish, testlar va savol-javoblar uchun iltimos <b>Trener Agent</b> botiga yozing: @desco_trener_bot (yoki u qo'shilgan guruhda yozing).`, {
                  parse_mode: "HTML",
                  reply_to_message_id: msg.message_id
                });
                return;
              }
            } else if (botName === "Trener_Bot") {
              if (isFinanceRequest) {
                const isExecutionRequest = lowerClean.includes("ishga tushir") || lowerClean.includes("run");
                if (!isExecutionRequest) {
                  await botInstance.sendMessage(chatId, `📊 <b>Men xodimlar treneriman!</b>\n\nMoliyaviy hisobotlar, sdelkalar va yangi buyurtmalarni qo'shish uchun iltimos <b>Hisobchi Agent</b> botiga yozing: @desco_hisobchi_bot (yoki u qo'shilgan guruhda yozing).`, {
                    parse_mode: "HTML",
                    reply_to_message_id: msg.message_id
                  });
                  return;
                }
              }
            } else if (botName === "Dizayner_Bot") {
              if (isFinanceRequest && !isTextDesignRequest) {
                await botInstance.sendMessage(chatId, `📊 <b>Men ijodiy Dizayner Agentman!</b>\n\nMoliyaviy hisobotlar, qarzdorliklar va jadvallar bilan ishlash uchun iltimos <b>Hisobchi Agent</b> botiga yozing: @desco_hisobchi_bot (yoki u qo'shilgan guruhda yozing).`, {
                  parse_mode: "HTML",
                  reply_to_message_id: msg.message_id
                });
                return;
              }
            }

            // Agar Bosh Menejer bot bo'lsa va agentni ishga tushirish so'ralgan bo'lsa
            if (botName === "Trener_Bot") {
              let targetAgent = null;
              let displayName = "";

              if (lowerClean.includes("supervayzer") || lowerClean.includes("supervisor")) {
                targetAgent = "supervayzer";
                displayName = "Supervayzer";
              } else if (lowerClean.includes("trener") || lowerClean.includes("coach") || lowerClean.includes("coaching")) {
                targetAgent = "trener";
                displayName = "Trener";
              } else if (lowerClean.includes("qarzdorlik") || lowerClean.includes("debt") || lowerClean.includes("nasiya") || lowerClean.includes("qarzdor")) {
                targetAgent = "qarzdorlik";
                displayName = "Qarzdorlik";
              } else if (lowerClean.includes("rivojlantirish") || lowerClean.includes("rivojlanish") || lowerClean.includes("liam")) {
                targetAgent = "rivojlantirish";
                displayName = "Rivojlantirish";
              } else if (lowerClean.includes("ceo") || lowerClean.includes("hisobot")) {
                targetAgent = "ceo";
                displayName = "CEO Hisobot";
              }

              const isExecutionRequest = lowerClean.includes("ishga tushir") || 
                                         lowerClean.includes("yurgiz") || 
                                         lowerClean.includes("ishlat") || 
                                         lowerClean.includes("run") || 
                                         lowerClean.includes("bajar") || 
                                         lowerClean.includes("start") ||
                                         lowerClean.includes("tayyorla");

              if (targetAgent && isExecutionRequest) {
                const statusMsg = await botInstance.sendMessage(chatId, `🔄 <b>${displayName}</b> agenti ishga tushirilmoqda. Iltimos kuting...`, {
                  parse_mode: "HTML",
                  reply_to_message_id: msg.message_id
                });
                await botInstance.sendChatAction(chatId, "typing");

                try {
                  let result;
                  if (targetAgent === "supervayzer") result = await runSupervayzer();
                  else if (targetAgent === "trener") result = await runTrener();
                  else if (targetAgent === "qarzdorlik") result = await runQarzdorlik({ tone: "neytral" });
                  else if (targetAgent === "rivojlantirish") result = await runRivojlantirish();
                  else if (targetAgent === "ceo") result = await runCeo();

                  let resultText = JSON.stringify(result, null, 2);
                  if (resultText.length > 3000) resultText = resultText.slice(0, 3000) + "... (qisqartirildi)";

                  await botInstance.sendMessage(chatId, `✅ <b>${displayName} agenti ishni yakunladi!</b>\n\n📝 <b>Batafsil natija:</b>\n<pre>${resultText}</pre>`, {
                    parse_mode: "HTML",
                    reply_to_message_id: msg.message_id
                  });
                  await botInstance.deleteMessage(chatId, statusMsg.message_id).catch(() => {});
                } catch (err) {
                  await botInstance.sendMessage(chatId, `❌ <b>${displayName} agentini ishga tushirishda xatolik yuz berdi:</b>\n<code>${err.message}</code>`, {
                    parse_mode: "HTML",
                    reply_to_message_id: msg.message_id
                  });
                  await botInstance.deleteMessage(chatId, statusMsg.message_id).catch(() => {});
                }
                return;
              }
            }

            // Rasm yaratish/dizayn so'rovi (matnli) - faqat Dizayner Botda ishlaydi!
            if (botName === "Dizayner_Bot") {
              const isTextDesignRequest = lowerClean.includes("rasm") || 
                                           lowerClean.includes("logo") || 
                                           lowerClean.includes("dizayn") || 
                                           lowerClean.includes("tasvir") || 
                                           lowerClean.includes("chiz") ||
                                           lowerClean.includes("picture") ||
                                           lowerClean.includes("image") ||
                                           lowerClean.includes("yarat") ||
                                           lowerClean.includes("yasab") ||
                                           lowerClean.includes("generate") ||
                                           lowerClean.includes("create");

              if (isTextDesignRequest) {
                const statusMsg = await botInstance.sendMessage(chatId, "🎨 <b>Dizayner Agent: Yangi reklama konsepsiyasi/logo yaratilmoqda...</b>", {
                  parse_mode: "HTML",
                  reply_to_message_id: msg.message_id
                });
                await botInstance.sendChatAction(chatId, "upload_photo");

                try {
                  const expandedPrompt = await expandPromptWithGpt(cleanText);
                  console.log(`[Dizayner Agent Text Request] Expanded Prompt: ${expandedPrompt}`);
                  
                  const generatedImageUrl = await generateDalleImage(expandedPrompt);

                  await botInstance.sendPhoto(chatId, generatedImageUrl, {
                    caption: `🎨 <b>Dizayner Agentdan Premium Reklama Tasviri:</b>\n\n📌 <b>Prompt:</b> <i>${expandedPrompt.slice(0, 800)}</i>`,
                    parse_mode: "HTML",
                    reply_to_message_id: msg.message_id
                  });

                  await botInstance.deleteMessage(chatId, statusMsg.message_id).catch(() => {});
                } catch (err) {
                  console.error("[Dizayner Agent Text Request Error]", err);
                  await botInstance.sendMessage(chatId, `❌ Tasvir yaratishda xatolik yuz berdi: ${err.message}`, {
                    reply_to_message_id: msg.message_id
                  });
                  await botInstance.deleteMessage(chatId, statusMsg.message_id).catch(() => {});
                }
                return;
              }
            }

            // Aks holda oddiy savol tariqasida AI agentga yuboramiz
            await handleAsk(botInstance, chatId, cleanText, msg.message_id, botName);
          }
        }
      } catch (err) {
        console.error(`[TelegramBot - ${botName}] Guruh xabarini tahlil qilishda xato:`, err.message);
      }
      return;
    }

    if (!text) return;

    // 1. Tizimga kirish (/login <password>)
    if (text.startsWith("/login")) {
      const parts = text.split(/\s+/);
      const inputPass = parts[1];
      if (inputPass === CEO_PASSWORD) {
        verifiedCeoChatId = chatId;
        await botInstance.sendMessage(
          chatId,
          `✅ Muvaffaqiyatli kirdingiz! Shaxsiy Chat ID: <code>${chatId}</code> faollashtirildi.\nEndi buyruqlarni yuborishingiz mumkin.`,
          { parse_mode: "HTML" }
        );
      } else {
        await botInstance.sendMessage(chatId, "❌ Parol noto'g'ri. Qaytadan urining.");
      }
      return;
    }

    // 1.1. Boshlang'ich start yoki yordam buyruqlari (har doim ochiq)
    const lowerText = text.toLowerCase();
    if (lowerText === "/start" || lowerText === "/help") {
      if (chatId !== verifiedCeoChatId && msg.chat.type === "private") {
        let helpText = `👋 <b>Assalomu alaykum! Men Desco AI Boshqaruv botiman.</b>\n\n`;
        helpText += `🔒 <b>Tizim himoyalangan.</b>\n\nBotdan to'liq foydalanish va buyruqlarni yuborish uchun tizimga kiring:\n`;
        helpText += `➡️ <code>/login &lt;parol&gt;</code> buyrug'ini yuboring (Masalan: <code>/login hunter123</code>).`;
        await botInstance.sendMessage(chatId, helpText, { parse_mode: "HTML" });
        return;
      }
      // Agar tizimga kirgan bo'lsa yoki guruh bo'lsa, oddiy yordamni ko'rsatamiz
      await sendHelp(botInstance, chatId, botName);
      return;
    }

    // 2. Ruxsat tekshiruvi (faqat tasdiqlangan CEO va faqat shaxsiy chatda)
    if (chatId !== verifiedCeoChatId) {
      if (msg.chat.type === "private") {
        await botInstance.sendMessage(
          chatId,
          "🔒 Tizim himoyalangan. Kirish uchun <code>/login &lt;parol&gt;</code> buyrug'ini yuboring yoki admin bilan bog'laning.",
          { parse_mode: "HTML" }
        );
      }
      return;
    }

    // 3. Buyruqlar boshqaruvi
    const command = text.split(/\s+/)[0].toLowerCase();

    try {
      switch (command) {
        case "/status":
          await handleStatus(botInstance, chatId);
          break;

        case "/run":
          await handleRun(botInstance, chatId, text);
          break;

        case "/tasks":
          await handleTasks(botInstance, chatId);
          break;

        case "/send":
          await handleSend(botInstance, chatId, text);
          break;

        case "/ask":
          await handleAsk(botInstance, chatId, text, null, botName);
          break;

        case "/crm":
        case "/leads":
          await handleCrm(botInstance, chatId);
          break;

        case "/design":
          await handleDesign(botInstance, chatId, text);
          break;

        case "/search":
          await handleSearch(botInstance, chatId, text);
          break;

        default:
          await botInstance.sendMessage(
            chatId,
            "Noma'lum buyruq. Mavjud buyruqlarni ko'rish uchun /help yozing."
          );
      }
    } catch (err) {
      console.error(`[TelegramBot - ${botName} Command Error]`, err);
      await botInstance.sendMessage(chatId, `⚠️ Xatolik yuz berdi: ${err.message}`);
    }
  });

  botInstance.on("callback_query", async (callbackQuery) => {
    const action = callbackQuery.data;
    const msg = callbackQuery.message;
    const chatId = msg.chat.id.toString();

    if (chatId !== verifiedCeoChatId) {
      await botInstance.answerCallbackQuery(callbackQuery.id, { text: "Ruxsat berilmagan!" });
      return;
    }

    if (action.startsWith("debt_action:")) {
      const type = action.split(":")[1];
      try {
        const pending = await prisma.debtorReminder.findMany({
          where: { status: "PENDING" }
        });

        if (pending.length === 0) {
          await botInstance.answerCallbackQuery(callbackQuery.id, { text: "Kutilayotgan eslatmalar topilmadi." });
          await botInstance.editMessageText("🔔 Eslatmalar ro'yxati bo'sh.", {
            chat_id: chatId,
            message_id: msg.message_id
          });
          return;
        }

        if (type === "cancel") {
          await prisma.debtorReminder.updateMany({
            where: { status: "PENDING" },
            data: { status: "CANCELLED" }
          });
          await botInstance.answerCallbackQuery(callbackQuery.id, { text: "Eslatmalar bekor qilindi." });
          await botInstance.editMessageText("❌ Qarzdorlik eslatmalari bekor qilindi.", {
            chat_id: chatId,
            message_id: msg.message_id
          });
        }
        else if (type === "details") {
          let details = `🔍 <b>Kutilayotgan Eslatmalar Tafsilotlari:</b>\n\n`;
          pending.forEach((p, idx) => {
            details += `<b>${idx + 1}. ${p.clientName}</b> (${p.clientPhone})\n`;
            details += `💰 <b>Summa:</b> ${p.amount}\n`;
            details += `📝 <b>Menejer:</b> ${p.managerName}\n`;
            details += `✉️ <b>Xabar:</b> <i>${p.messageSent}</i>\n`;
            details += `───────────────────\n\n`;
          });
          await botInstance.sendMessage(chatId, details, { parse_mode: "HTML" });
          await botInstance.answerCallbackQuery(callbackQuery.id);
        }
        else if (type === "group") {
          const groupChatId = process.env.TELEGRAM_CHAT_ID_MANAGERS_GROUP;
          if (!groupChatId) {
            await botInstance.sendMessage(chatId, "⚠️ Guruhga yuborish uchun <code>.env</code> faylida <code>TELEGRAM_CHAT_ID_MANAGERS_GROUP</code> kiritilishi shart!", { parse_mode: "HTML" });
            await botInstance.answerCallbackQuery(callbackQuery.id);
            return;
          }

          for (const p of pending) {
            let tag = p.managerName || "Menejer";
            if (p.managerName) {
              const staff = await prisma.staffContact.findFirst({
                where: { displayName: { equals: p.managerName, mode: "insensitive" } }
              });
              if (staff && staff.telegramChatId) {
                tag = `<a href="tg://user?id=${staff.telegramChatId}">${p.managerName}</a>`;
              }
            }

            const warnMsg = `⚠️ <b>Qarzdorlik bo'yicha ogohlantirish:</b>\n\n` +
                            `👤 <b>Mijoz:</b> ${p.clientName || 'Noma\'lum'} (${p.clientPhone || 'Noma\'lum'})\n` +
                            `💰 <b>Summa:</b> ${p.amount || 'Noma\'lum'}\n` +
                            `🔑 <b>Mas'ul menejer:</b> ${tag}\n\n` +
                            `📝 <b>Topshiriq:</b> Bu qarzdorlik nima bo'ldi? Iltimos, mijoz bilan bog'lanib, holatni yangilang.`;

            await botInstance.sendMessage(groupChatId, warnMsg, { parse_mode: "HTML" });

            await prisma.debtorReminder.update({
              where: { id: p.id },
              data: { status: "SENT_GROUP" }
            });
          }

          await botInstance.answerCallbackQuery(callbackQuery.id, { text: "Guruhga yuborildi." });
          await botInstance.editMessageText("✅ Qarzdorlik ogohlantirishlari menejerlar guruhiga yuborildi.", {
            chat_id: chatId,
            message_id: msg.message_id
          });
        }
        else if (type === "client") {
          const { sendTelegramMessage } = require("./telegram.client");
          const TG_TOKEN_DEBTOR = process.env.TELEGRAM_BOT_TOKEN_QARZDORLIK;

          let sentCount = 0;
          let failCount = 0;

          for (const p of pending) {
            try {
              if (TG_TOKEN_DEBTOR) {
                await sendTelegramMessage(TG_TOKEN_DEBTOR, p.clientPhone, p.messageSent);
                await prisma.debtorReminder.update({
                  where: { id: p.id },
                  data: { status: "SENT_CLIENT" }
                });
                sentCount++;
              } else {
                failCount++;
              }
            } catch (err) {
              console.error(`[TelegramBot - ${botName}] Mijozga yuborishda xato:`, err.message);
              failCount++;
            }
          }

          await botInstance.answerCallbackQuery(callbackQuery.id, { text: "Mijozlarga yuborildi." });
          await botInstance.editMessageText(`✅ Shaxsiy mijoz xabarlari yakunlandi. Muvaffaqiyatli: ${sentCount}, Xato: ${failCount}`, {
            chat_id: chatId,
            message_id: msg.message_id
          });
        }
      } catch (err) {
        console.error(`[TelegramBot - ${botName} Callback Error]`, err);
        await botInstance.answerCallbackQuery(callbackQuery.id, { text: "Xatolik yuz berdi." });
      }
    }
  });
}

// Yordamchi xabarnoma
async function sendHelp(botInstance, chatId, botName) {
  let helpText = "";
  if (botName === "Qarzdorlik_Bot") {
    helpText = `💰 <b>Qarzdorlik va Nasiya Boshqaruv Agenti</b>\n\n` +
               `Men Google Sheets va ma'lumotlar bazasini real-time tahlil qilib, qarzdorliklar bo'yicha savollaringizga javob beraman.\n\n` +
               `<b>Mavjud savol ko'rinishlari (menga tag qilib yuboring):</b>\n` +
               `• <i>Jami nech pul qarzdorligimiz bor?</i> - Jami faol qarzlar summasini hisoblab beraman.\n` +
               `• <i>To'lov muddati yaqinlashayotganlar nechta?</i> - Yaqin kunlarda to'lov qilishi kerak bo'lganlar soni.\n` +
               `• <i>Kechikkanlar kimlar?</i> - Muddati o'tib ketgan qarzdorlar va mas'ul menejerlar ro'yxati.\n` +
               `• <i>&lt;mijoz_ismi&gt; qancha qarzi bor?</i> - Mijoz bo'yicha alohida ma'lumot.\n\n` +
               `Menga guruhda tag qilib (masalan: <code>@Qarzdors_bot jami qarz qancha?</code>) istalgan savolingizni berishingiz mumkin! 🤝`;
  } else {
    helpText = `🤖 <b>Desco AI Ofis Bosh Menejeri</b>\n\n` +
               `Men ofisdagi barcha agentlarni (Supervayzer, Trener, Dizayner, Rivojlantirish, Instagram DM) boshqaraman va sizga hisobotlar beraman.\n\n` +
               `<b>Mavjud buyruqlar:</b>\n` +
               `• /status - Barcha agentlarning oxirgi faolligi va ochiq muammolar.\n` +
               `• /tasks - Xodimlarga topshirilgan faol coaching vazifalari.\n` +
               `• /run &lt;agent_nomi&gt; - Agentni qo'lda ishga tushirish (masalan: <code>/run supervayzer</code>, <code>/run ceo</code>).\n` +
               `• /send &lt;xodim_ismi&gt; &lt;xabar&gt; - Xodimga Telegram orqali xabar yuborish.\n` +
               `• /ask &lt;savol&gt; - Tizim statistikasi bo'yicha AI yordamchidan so'rash.\n` +
               `• /design &lt;so'rov&gt; - Premium copywriting matni va AI rasm promptini olish.\n` +
               `• /search &lt;so'rov&gt; - Guruh va kanallardan qidirish.\n\n` +
               `<b>🖼️ Reklama Rasm va Logotip generatsiyasi:</b>\n` +
               `Menga mahsulot rasmini yuborib, izohda <i>"shunga mos reklama rasmi qilib ber"</i> yoki <i>"logo yasab ber"</i> deb yozsangiz, rasmni tahlil qilib siz uchun yangi premium tasvir generatsiya qilib beraman!`;
  }
  await botInstance.sendMessage(chatId, helpText, { parse_mode: "HTML" });
}

// Tizim holatini tekshirish
async function handleStatus(botInstance, chatId) {
  await botInstance.sendChatAction(chatId, "typing");
  
  // Oxirgi loglarni guruhlash
  const agents = [
    "Supervayzer_Agent",
    "Trener_Agent",
    "Qarzdorlik_Agent",
    "Rivojlantirish_Agent",
    "CEO_Agent",
    "Instagram_DM_Agent",
    "Dizayner_Agent"
  ];

  let statusText = "📊 <b>Agentlar Holati:</b>\n\n";

  for (const agent of agents) {
    const lastLog = await prisma.agentLog.findFirst({
      where: { agentName: agent },
      orderBy: { createdAt: "desc" },
    });

    if (lastLog) {
      const statusIcon = lastLog.status === "success" ? "🟢" : "🔴";
      const dateStr = new Date(lastLog.createdAt).toLocaleString("uz-UZ");
      statusText += `${statusIcon} <b>${agent.replace("_Agent", "")}</b>: ${lastLog.status.toUpperCase()} (${dateStr}, ${lastLog.latencyMs}ms)\n`;
    } else {
      statusText += `⚪ <b>${agent.replace("_Agent", "")}</b>: Ishga tushmagan\n`;
    }
  }

  const openIssuesCount = await prisma.agentIssue.count({ where: { status: "ochiq" } });
  const pendingTasksCount = await prisma.agentTask.count({ where: { status: "berildi" } });

  statusText += `\n⚠️ <b>Ochiq muammolar:</b> ${openIssuesCount} ta\n`;
  statusText += `📋 <b>Faol vazifalar (menejerlarda):</b> ${pendingTasksCount} ta`;

  await botInstance.sendMessage(chatId, statusText, { parse_mode: "HTML" });
}

// Agentlarni qo'lda ishga tushirish
async function handleRun(botInstance, chatId, text) {
  const parts = text.split(/\s+/);
  const agentName = parts[1] ? parts[1].toLowerCase() : "";
  const arg = parts[2] ? parts[2].toLowerCase() : "neytral";

  if (!agentName) {
    await botInstance.sendMessage(chatId, "Iltimos, agent nomini yozing. Masalan: <code>/run supervayzer</code>", {
      parse_mode: "HTML",
    });
    return;
  }

  await botInstance.sendMessage(chatId, `🔄 <b>${agentName.toUpperCase()}</b> agenti ishga tushirilmoqda... (parametr: <code>${arg}</code>)`, {
    parse_mode: "HTML",
  });
  await botInstance.sendChatAction(chatId, "typing");

  let result;
  try {
    switch (agentName) {
      case "supervayzer":
        result = await runSupervayzer();
        break;
      case "trener":
        result = await runTrener();
        break;
      case "qarzdorlik":
        result = await runQarzdorlik({ tone: arg });
        if (result.pendingReminders && result.pendingReminders.length > 0) {
          await sendCeoQarzdorlikPrompt(result.pendingReminders, result.summary);
          return;
        }
        break;
      case "rivojlantirish":
        result = await runRivojlantirish();
        break;
      case "ceo":
        result = await runCeo();
        break;
      default:
        await botInstance.sendMessage(chatId, "❌ Noma'lum agent. Quyidagilardan birini tanlang: <i>supervayzer, trener, qarzdorlik, rivojlantirish, ceo</i>", {
          parse_mode: "HTML",
        });
        return;
    }

    await botInstance.sendMessage(chatId, `✅ <b>Muvaffaqiyatli bajarildi.</b>\n\nNatija:\n<pre>${JSON.stringify(result, null, 2).slice(0, 3000)}</pre>`, {
      parse_mode: "HTML",
    });
  } catch (err) {
    await botInstance.sendMessage(chatId, `❌ Agentni bajarishda xatolik: ${err.message}`);
  }
}

// Faol vazifalar ro'yxati
async function handleTasks(botInstance, chatId) {
  await botInstance.sendChatAction(chatId, "typing");
  const tasks = await prisma.agentTask.findMany({
    where: { status: "berildi" },
    orderBy: { createdAt: "desc" },
    take: 10,
  });

  if (tasks.length === 0) {
    await botInstance.sendMessage(chatId, "📋 Hozirda faol/bajarilmagan vazifalar mavjud emas.");
    return;
  }

  let text = "📋 <b>Menejerlardagi faol vazifalar (top 10):</b>\n\n";
  tasks.forEach((t, i) => {
    const dateStr = new Date(t.deadline).toLocaleDateString("uz-UZ");
    text += `${i + 1}. 👤 <b>${t.assignedTo}</b>: ${t.description}\n⏳ Muddat: ${dateStr} | Ustuvorlik: ${t.priority.toUpperCase()}\n\n`;
  });

  await botInstance.sendMessage(chatId, text, { parse_mode: "HTML" });
}

// Xodimga xabar yuborish
async function handleSend(botInstance, chatId, text) {
  const match = text.match(/^\/send\s+(\S+)\s+(.+)$/s);
  if (!match) {
    await botInstance.sendMessage(
      chatId,
      "Tizimda ishlash formati: <code>/send &lt;xodim_ismi&gt; &lt;xabar matni&gt;</code>\nMasalan: <code>/send Aziz Mijoz bilan zudlik bilan bog'laning</code>",
      { parse_mode: "HTML" }
    );
    return;
  }

  const staffName = match[1];
  const messageText = match[2];

  const recipientChatId = await resolveChatId(staffName);

  if (!recipientChatId) {
    const activeStaff = await listActiveStaff();
    const names = activeStaff.map((s) => s.displayName).join(", ");
    await botInstance.sendMessage(
      chatId,
      `❌ Xodim <b>"${staffName}"</b> topilmadi yoki faol emas.\nMavjud faol xodimlar: <i>${names}</i>`,
      { parse_mode: "HTML" }
    );
    return;
  }

  await botInstance.sendChatAction(chatId, "typing");
  
  // Xodimga bot orqali xabar yuborish
  await botInstance.sendMessage(
    recipientChatId,
    `💬 <b>CEO (Mirabbos) sizga xabar yubordi:</b>\n\n"${messageText}"`
  );

  await botInstance.sendMessage(chatId, `✅ Xabar <b>${staffName}</b>ga muvaffaqiyatli yuborildi.`, {
    parse_mode: "HTML",
  });
}

function cleanTelegramHtml(text) {
  if (!text) return "";
  
  // 1. Markdown kod bloklarini (```html) olib tashlaymiz
  let cleaned = text.replace(/```html/gi, "").replace(/```/g, "").trim();

  // 2. Style bloklari va ularning tarkibini butunlay o'chiramiz
  cleaned = cleaned.replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "");

  // 3. Telegram qo'llab-quvvatlamaydigan hujjat teglarini tozalaymiz
  cleaned = cleaned.replace(/<\/?html>/gi, "");
  cleaned = cleaned.replace(/<\/?body>/gi, "");
  cleaned = cleaned.replace(/<\/?head>/gi, "");
  cleaned = cleaned.replace(/<meta[^>]*>/gi, "");

  // 4. Blok teglarini oddiy qator o'tishlariga va belgilarga almashtiramiz
  cleaned = cleaned.replace(/<li>/gi, "• ").replace(/<\/li>/gi, "\n");
  cleaned = cleaned.replace(/<\/?ul>/gi, "");
  cleaned = cleaned.replace(/<\/?ol>/gi, "");
  cleaned = cleaned.replace(/<p>/gi, "").replace(/<\/p>/gi, "\n\n");
  cleaned = cleaned.replace(/<div[^>]*>/gi, "").replace(/<\/div>/gi, "\n");
  cleaned = cleaned.replace(/<br\s*\/?>/gi, "\n");

  return cleaned.trim();
}

// AI yordamchidan savol so'rash
async function handleAsk(botInstance, chatId, text, replyToMessageId = null, botName = "Trener_Bot") {
  const cleanQuestion = text.replace(/^\/ask\s*/i, "").trim();

  if (!cleanQuestion) {
    await botInstance.sendMessage(chatId, "Iltimos, AI yordamchiga savol yozing. Masalan: <code>/ask Bugun qanday muammolar aniqlandi?</code>", {
      parse_mode: "HTML",
    });
    return;
  }

  const typingMsg = await botInstance.sendMessage(chatId, "🤔 AI ma'lumotlarni tahlil qilmoqda, iltimos kuting...", {
    reply_to_message_id: replyToMessageId
  });
  await botInstance.sendChatAction(chatId, "typing");

  try {
    const issues = await prisma.agentIssue.findMany({
      where: { status: "ochiq" },
      orderBy: { createdAt: "desc" },
      take: 10,
    });

    const tasks = await prisma.agentTask.findMany({
      where: { status: "berildi" },
      orderBy: { createdAt: "desc" },
      take: 10,
    });

    const reports = await prisma.dailyReport.findMany({
      orderBy: { reportDate: "desc" },
      take: 3,
    });

    // Google Sheets'dan real-time qarzdorlarni o'qiymiz
    const { readDebtRows } = require("./googleSheets.client");
    let sheetRows = [];
    try {
      sheetRows = await readDebtRows();
    } catch (err) {
      console.error("[Sheets Read Error]", err);
      let errorMsg = `❌ <b>Google Sheets ma'lumotlarini o'qishda xato yuz berdi:</b>\n\n<code>${err.message}</code>`;
      
      if (err.message.includes("not been used") || err.message.includes("disabled")) {
        errorMsg = `⚠️ <b>Google Sheets API faollashtirilmagan:</b>\n\n` +
                   `Iltimos, Google Cloud konsolida Sheets API-ni yoqing:\n` +
                   `🔗 <b>Havola:</b> https://console.developers.google.com/apis/api/sheets.googleapis.com/overview?project=1069333396632`;
      } else if (err.message.includes("permission") || err.message.includes("caller does not have")) {
        let serviceAccountEmail = "google-service-account emailingiz";
        try {
          const fs = require("fs");
          const path = require("path");
          const creds = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), "./credentials/google-service-account.json"), "utf-8"));
          serviceAccountEmail = creds.client_email || serviceAccountEmail;
        } catch {}
        
        errorMsg = `⚠️ <b>Google Sheets ruxsati yo'q:</b>\n\n` +
                   `Ushbu service account emailini nusxalang:\n` +
                   `<code>${serviceAccountEmail}</code>\n\n` +
                   `Uni Google Sheets jadvalingiz sozlamalaridan (Share / Поделиться) <b>"Editor" (Редактор)</b> yoki <b>"Viewer" (Читатель)</b> sifatida qo'shing.`;
      }

      await botInstance.editMessageText(errorMsg, {
        chat_id: chatId,
        message_id: typingMsg.message_id,
        parse_mode: "HTML"
      });
      return;
    }

    // Desco CRM ma'lumotlarini o'qiymiz
    const descoCrm = require("./descoCrm.client");
    let crmDeals = [];
    let crmCalls = [];
    try {
      crmDeals = await descoCrm.getRecentDeals({ sinceHours: 24 });
      crmCalls = await descoCrm.getRecentCalls({ sinceHours: 24 });
    } catch (err) {
      console.error("[descoCrm Read Error inside handleAsk]", err);
    }

    const context = {
      open_issues: issues,
      active_tasks: tasks,
      recent_daily_reports: reports.map((r) => r.reportText),
      google_sheets_debtors: sheetRows.map(r => ({
        ism: r.ism,
        telefon: r.telefon,
        mahsulot: r.mahsulot,
        jamiSumma: r.jamiSumma,
        oylikTolov: r.oylikTolov,
        keyingiTolovSanasi: r.keyingiTolovSanasi,
        holat: r.holat,
        masulMenejer: r.masulMenejer
      })),
      recent_crm_deals: crmDeals,
      recent_crm_calls: crmCalls
    };

    let systemPrompt = `Sen Desco Premium va The CHOY AI agentlar ofisining aqlli boshqaruv yordamchisisan.
Mirabbos (CEO) senga savol berdi.
Quyida senga tizimdagi faol muammolar, faol topshiriqlar, kunlik hisobotlar, Google Sheets jadvalidagi barcha faol qarzdorlar va Desco CRM dan so'nggi 24 soatdagi kelishuvlar va qo'ng'iroqlar ro'yxati taqdim etilgan.
Sening vazifang — ushbu ma'lumotlardan foydalanib, savolga o'zbek tilida javob berish.

QOIDALAR:
1. Javoblarni juda qisqa, lo'nda, aniq va samarali yozing. Mirabbos uzun va batafsil tushuntirishlarni yoqtirmaydi.
2. Ohang: O'ta muloyim (doimo "Siz" deb murojaat qilgan holda), professional va hurmat saqlangan bo'lsin.
3. Uzunlik: Oddiy savollar uchun javobingiz 2-3 ta qisqa jumlada yoki lo'nda ro'yxat ko'rinishida bo'lsin.
4. Kritik holatlar (Critical Escalations): Faqatgina jiddiy xatolar, to'lov muddati o'ta kechikkan qarzdorlar yoki operatsion anomaliyalar yuz berganidagina batafsilroq va uzunroq hisobot berishga ruxsat beriladi.
5. Agar savol jami qarzdorlik haqida bo'lsa, jadvaldan hisoblang. Agar CRM haqida bo'lsa, CRM ma'lumotlaridan foydalaning.
6. Tizimda statusi 'Yopildi-yutuq' (Closed Won) bo'lgan har bir deal (kelishuv) — muvaffaqiyatli "Yangi Buyurtma (Zakaz)" hisoblanadi. Agar buyurtmalar soni so'ralsa, "Jami muvaffaqiyatli tushgan buyurtmalar (zakazlar) soni: X ta" deb eng boshida ko'rsating.
7. HTML formatida (bold <b>, italic <i>, pre, code, u, s, a teglari yordamida) formatlang. Boshqa teglardan mutlaqo foydalanmang!`;

    if (botName === "Dizayner_Bot") {
      systemPrompt = `Sen Desco Premium va The CHOY brendlarining professional ijodiy Kopirayteri va Reklama Dizaynerisan.
Mirabbos (CEO) senga reklama matni yozish, story rejasi, reels skripti yoki ijodiy g'oya yaratish bo'yicha so'rov berdi.
Sening vazifang — ushbu so'rovga o'zbek tilida reklama matni yoki skript yozib berish.

QOIDALAR:
1. Javobingizni qisqa, jozibali, aniq va samarali yozing. Ortiqcha gap va kirish so'zlaridan qoching.
2. Ohang: O'ta muloyim ("Siz" deb), professional va to'g'ri bo'lsin. Brend ovozini saqla: Desco Premium uchun premium va jiddiy; The CHOY uchun samimiy, emoji'li va yoshlarbop.
3. Uzunlik: Reklama matni va konsepsiya lo'nda bo'lsin. Faqat buyurtmachi murakkab/uzun reels skriptini aniq so'raganidagina uzunroq yozish mumkin.
4. HTML formatida (bold <b>, italic <i>, code, pre teglari yordamida) formatlang. Boshqa teglardan foydalanmang!`;
    }

    const { raw } = await callClaude(
      systemPrompt,
      JSON.stringify({ question: cleanQuestion, system_context: context }),
      { expectJson: false, maxTokens: 1500 }
    );

    const cleaned = cleanTelegramHtml(raw);

    await botInstance.editMessageText(cleaned, {
      chat_id: chatId,
      message_id: typingMsg.message_id,
      parse_mode: "HTML"
    });
  } catch (err) {
    console.error("[Claude Ask Error]", err);
    await botInstance.editMessageText(`❌ Savolga javob olishda xatolik yuz berdi: ${err.message}`, {
      chat_id: chatId,
      message_id: typingMsg.message_id
    });
  }
}

// CRM leads va deals holati haqida batafsil ma'lumot berish
async function handleCrm(botInstance, chatId) {
  const typingMsg = await botInstance.sendMessage(chatId, "📊 <b>Desco CRM tizimidan so'nggi 24 soatlik leadlar va qo'ng'iroqlar tahlil qilinmoqda...</b>", {
    parse_mode: "HTML"
  });
  await botInstance.sendChatAction(chatId, "typing");

  try {
    const descoCrm = require("./descoCrm.client");
    const deals = await descoCrm.getRecentDeals({ sinceHours: 24 });
    const calls = await descoCrm.getRecentCalls({ sinceHours: 24 });

    const systemPrompt = `Sen Desco CRM tizimidan kelgan ma'lumotlarni tahlil qiluvchi professional Sales & Leads Analitigisan.
Senga so'nggi 24 soatdagi kelishuvlar (deals) va qo'ng'iroqlar (calls) taqdim etilgan.
Sening vazifang — sotuv hisobotini o'zbek tilida tayyorlash.

QOIDALAR:
1. Hisobotni juda qisqa, lo'nda, faktlarga asoslangan va o'ta samarali tarzda yozing. Ortiqcha gaplardan qoching.
2. Ohang: O'ta muloyim (doimo "Siz" deb), professional va hurmat saqlangan bo'lsin.
3. Uzunlik: Oddiy holatda qisqa (100 so'zgacha). Faqat jiddiy operatsion xatolar yoki bog'lanilmagan ko'p sonli leadlar yuz berganda (kritik holatlarda) batafsilroq yozing.
4. Tizimda statusi 'Yopildi-yutuq' (Closed Won) bo'lgan har bir deal — muvaffaqiyatli "Yangi Buyurtma (Zakaz)" hisoblanadi. Hisobotingizning eng boshida "Jami muvaffaqiyatli tushgan buyurtmalar (zakazlar) soni: X ta" deb ko'rsating.
5. HTML formatida (bold <b>, italic <i>, code, pre, u, s, a teglari yordamida) formatlang. Boshqa teglardan foydalanmang!`;

    const { raw } = await callClaude(
      systemPrompt,
      JSON.stringify({ deals, calls }),
      { expectJson: false, maxTokens: 1200 }
    );

    const cleaned = cleanTelegramHtml(raw);

    await botInstance.editMessageText(cleaned, {
      chat_id: chatId,
      message_id: typingMsg.message_id,
      parse_mode: "HTML"
    });
  } catch (err) {
    console.error("[handleCrm Error]", err);
    await botInstance.editMessageText(`❌ CRM hisobotini tayyorlashda xatolik yuz berdi: ${err.message}`, {
      chat_id: chatId,
      message_id: typingMsg.message_id
    });
  }
}

// Dizayn brifini generatsiya qilish
async function handleDesign(botInstance, chatId, text) {
  const parts = text.split(/\s+/);
  const requestText = parts.slice(1).join(" ");

  if (!requestText) {
    await botInstance.sendMessage(
      chatId,
      "Iltimos, dizayn so'rovingizni yozing. Masalan: <code>/design Yangi massaj kreslo chegirmasi</code>",
      { parse_mode: "HTML" }
    );
    return;
  }

  await botInstance.sendMessage(chatId, "🎨 <b>Dizayner Agent</b> premium konsepsiya va AI rasm promptlarini tayyorlamoqda...");
  await botInstance.sendChatAction(chatId, "typing");

  const { generateDesignBrief } = require("../agents/dizayner/dizayner.service");

  try {
    const result = await generateDesignBrief({
      requestText,
      brand: "desco_premium"
    });

    if (!result || !result.variants) {
      throw new Error("Dizayn variantlari topilmadi.");
    }

    let reply = `🎨 <b>Senior AI Dizaynerdan Premium Konsepsiyalar:</b>\n\n`;

    result.variants.forEach((v, i) => {
      reply += `<b>VARIANT ${i + 1}:</b>\n`;
      reply += `📌 <b>Sarlavha:</b> ${v.headline}\n`;
      reply += `🏷️ <b>Tagline:</b> ${v.tagline}\n`;
      reply += `✍️ <b>Framework (${v.format}):</b>\n<i>${v.copywriting_framework || ''}</i>\n\n`;
      reply += `👁️ <b>Vizual g'oya:</b> ${v.visual_idea}\n`;
      reply += `🎨 <b>Ranglar palitrasi:</b> ${v.color_direction}\n`;
      reply += `🖼️ <b>Rasm Generatsiya Prompti (Flux/Midjourney):</b>\n<code>${v.generation_prompt}</code>\n\n`;
      reply += `───────────────────\n\n`;
    });

    await botInstance.sendMessage(chatId, reply, { parse_mode: "HTML" });
  } catch (err) {
    console.error("[TelegramBot Design Error]", err);
    await botInstance.sendMessage(chatId, `❌ Dizayn konsepsiyasini tayyorlashda xatolik: ${err.message}`);
  }
}

// Guruh va kanallardan qidirish funksiyasi
async function handleSearch(botInstance, chatId, text) {
  const parts = text.split(/\s+/);
  const query = parts.slice(1).join(" ");

  if (!query) {
    await botInstance.sendMessage(
      chatId,
      "Iltimos, qidiruv matnini kiriting. Masalan: <code>/search shartnoma</code>",
      { parse_mode: "HTML" }
    );
    return;
  }

  await botInstance.sendMessage(chatId, `🔍 Guruh va kanallardan <b>"${query}"</b> bo'yicha qidirilmoqda...`, { parse_mode: "HTML" });
  await botInstance.sendChatAction(chatId, "typing");

  try {
    const matches = await prisma.groupMessage.findMany({
      where: {
        text: {
          contains: query,
          mode: "insensitive"
        }
      },
      orderBy: {
        createdAt: "desc"
      },
      take: 10
    });

    if (matches.length === 0) {
      await botInstance.sendMessage(chatId, `❌ <b>"${query}"</b> bo'yicha hech qanday xabar topilmadi.`);
      return;
    }

    let reply = `🔍 <b>Qidiruv Natijalari (Oxirgi 10 ta):</b>\n\n`;
    matches.forEach((m, idx) => {
      const date = new Date(m.createdAt).toLocaleString("uz-UZ");
      reply += `<b>${idx + 1}. [${m.chatTitle || 'Guruh/Kanal'}]</b> - ${m.sender} (${date}):\n`;
      reply += `<i>${m.text}</i>\n`;
      reply += `───────────────────\n\n`;
    });

    await botInstance.sendMessage(chatId, reply, { parse_mode: "HTML" });
  } catch (err) {
    console.error("[TelegramBot Search Error]", err);
    await botInstance.sendMessage(chatId, `❌ Qidiruvda xatolik yuz berdi: ${err.message}`);
  }
}

// Qarzdorlik hisoboti va tasdiqlash tugmalari yuborish
async function sendCeoQarzdorlikPrompt(pendingReminders, summary) {
  if (!bot || !verifiedCeoChatId) {
    console.log("[TelegramBot] Bot yoki CEO bog'lanmagan, ogohlantirish yuborilmadi.");
    return;
  }

  const text = `🔔 <b>Qarzdorlik bo'yicha hisobot:</b>\n\n${summary}\n\nBugun jami <b>${pendingReminders.length} ta</b> eslatma yuborish kutilmoqda. Nima qilamiz?`;

  const inlineKeyboard = {
    inline_keyboard: [
      [
        { text: "👥 Menejerlar guruhiga yozish", callback_data: "debt_action:group" }
      ],
      [
        { text: "👤 Mijozlarga shaxsiy yozish", callback_data: "debt_action:client" }
      ],
      [
        { text: "🔍 Tafsilotlarni ko'rish", callback_data: "debt_action:details" },
        { text: "❌ Bekor qilish", callback_data: "debt_action:cancel" }
      ]
    ]
  };

  await bot.sendMessage(verifiedCeoChatId, text, {
    parse_mode: "HTML",
    reply_markup: inlineKeyboard
  });
}

async function analyzeImageAndCreateDallePrompt(imageUrl, captionText = "") {
  // If OpenAI API key is missing, fallback to Claude Vision
  if (!process.env.OPENAI_API_KEY && process.env.ANTHROPIC_API_KEY) {
    console.log("[analyzeImageAndCreateDallePrompt] OpenAI API kaliti yo'q, Claude Vision'dan foydalaniladi...");
    const imgRes = await fetch(imageUrl);
    if (!imgRes.ok) throw new Error(`Rasmni yuklab bo'lmadi: ${imgRes.status}`);
    const imgBuffer = await imgRes.arrayBuffer();
    const base64Data = Buffer.from(imgBuffer).toString("base64");
    const contentType = imgRes.headers.get("content-type") || "image/jpeg";

    const systemPrompt = `Sen premium AI dizayner yordamchisisan.
Foydalanuvchi senga mahsulot rasmini yubordi.
Rasmdagi mahsulotni diqqat bilan o'rgan va unga mos keladigan, DALL-E 3 orqali generatsiya qilish mumkin bo'lgan reklama uchun visual prompt (tasvir yaratish uchun inglizcha matn) tayyorla.
Javobingda faqat va faqat prompt matnini qaytar (hech qanday boshqa so'z, izoh yoki taglar qo'shma). Prompt ingliz tilida bo'lishi kerak. Reklama dizaynida yoki logoda matnlar ko'rinmasin (no text, typography or watermarks).`;

    const userContent = [
      {
        type: "image",
        source: {
          type: "base64",
          media_type: contentType,
          data: base64Data
        }
      },
      {
        type: "text",
        text: `Iltimos, ushbu mahsulot rasmini tahlil qil va unga mos keladigan DALL-E 3 reklama promptini tayyorla. Foydalanuvchining qo'shimcha so'rovi: "${captionText}"`
      }
    ];

    const anthropicRes = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": process.env.ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: process.env.CLAUDE_MODEL || "claude-3-5-sonnet-latest",
        max_tokens: 500,
        system: systemPrompt,
        messages: [{ role: "user", content: userContent }]
      }),
    });

    if (!anthropicRes.ok) {
      const errorBody = await anthropicRes.text();
      throw new Error(`Claude Vision tahlilida xato: ${anthropicRes.status} ${errorBody}`);
    }

    const data = await anthropicRes.json();
    return data.content?.[0]?.text?.trim() || "";
  }

  const url = "https://api.openai.com/v1/chat/completions";
  const body = {
    model: "gpt-4o",
    messages: [
      {
        role: "system",
        content: `Sen premium AI dizayner yordamchisisan.
Foydalanuvchi senga mahsulot rasmini yubordi.
Rasmdagi mahsulotni (u nima, qanday ko'rinishda, brendi/rangi va hk) diqqat bilan o'rgan.
So'ngra, ushbu mahsulotga mos keladigan, DALL-E 3 orqali generatsiya qilish mumkin bo'lgan juda chiroyli, reklama uchun mo'ljallangan visual prompt (tasvir yaratish uchun inglizcha matn) tayyorla.
Javobingda faqat va faqat DALL-E 3 promptini qaytar (hech qanday boshqa so'z, izoh yoki taglar qo'shma). Prompt ingliz tilida va professional bo'lishi kerak. Reklama dizaynida yoki logoda matnlar va logotiplar ko'rinmasin (no text, typography or watermarks).`
      },
      {
        role: "user",
        content: [
          { type: "text", text: `Iltimos, ushbu mahsulot rasmini tahlil qil va unga mos keladigan DALL-E 3 reklama promptini tayyorla. Foydalanuvchining qo'shimcha so'rovi: "${captionText}"` },
          {
            type: "image_url",
            image_url: {
              url: imageUrl
            }
          }
        ]
      }
    ],
    max_tokens: 500
  };

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${process.env.OPENAI_API_KEY}`
    },
    body: JSON.stringify(body)
  });

  if (!res.ok) {
    const errorBody = await res.text();
    throw new Error(`GPT-4o Vision tahlilida xato: ${res.status} ${errorBody}`);
  }

  const data = await res.json();
  return data.choices?.[0]?.message?.content?.trim() || "";
}

async function expandPromptWithGpt(userQuery) {
  // If OpenAI API key is missing, fallback to Claude
  if (!process.env.OPENAI_API_KEY && process.env.ANTHROPIC_API_KEY) {
    console.log("[expandPromptWithGpt] OpenAI API kaliti yo'q, Claude'dan foydalaniladi...");
    try {
      const systemPrompt = "You are a professional advertising designer. Expand the user's brief into a detailed, creative, high-quality prompt for DALL-E 3 to generate a premium advertisement image, logo, or concept graphic. Focus on sleek design, vibrant colors, premium lighting, and clean composition. Do not return any introduction or explanation, return ONLY the expanded prompt in English.";
      const { raw } = await callClaude(systemPrompt, userQuery, { expectJson: false, maxTokens: 800 });
      return raw.trim() || userQuery;
    } catch (err) {
      console.warn("[expandPromptWithGpt - Claude fallback] Xatolik:", err.message);
      return userQuery;
    }
  }

  const url = "https://api.openai.com/v1/chat/completions";
  const body = {
    model: "gpt-4o",
    messages: [
      {
        role: "system",
        content: "You are a professional advertising designer. Expand the user's brief into a detailed, creative, high-quality prompt for DALL-E 3 to generate a premium advertisement image, logo, or concept graphic. Focus on sleek design, vibrant colors, premium lighting, and clean composition. Do not return any introduction or explanation, return ONLY the expanded prompt in English."
      },
      {
        role: "user",
        content: userQuery
      }
    ]
  };

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${process.env.OPENAI_API_KEY}`
    },
    body: JSON.stringify(body)
  });

  if (!res.ok) {
    return userQuery; // fallback
  }

  const data = await res.json();
  return data.choices?.[0]?.message?.content?.trim() || userQuery;
}

async function generateDalleImage(prompt) {
  const url = "https://api.openai.com/v1/images/generations";
  
  try {
    // 1. DALL-E 3 orqali urinib ko'ramiz
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${process.env.OPENAI_API_KEY}`
      },
      body: JSON.stringify({
        model: "dall-e-3",
        prompt: prompt,
        n: 1,
        size: "1024x1024",
        quality: "standard"
      })
    });

    if (res.ok) {
      const json = await res.json();
      return json.data[0].url;
    }
    throw new Error("DALL-E 3 failed");
  } catch (err) {
    console.warn("[generateDalleImage] DALL-E 3 xatosi, DALL-E 2 ga fallback urinilmoqda...", err.message);
    try {
      // 2. DALL-E 2 orqali urinib ko'ramiz
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${process.env.OPENAI_API_KEY}`
        },
        body: JSON.stringify({
          model: "dall-e-2",
          prompt: prompt.slice(0, 1000),
          n: 1,
          size: "512x512"
        })
      });

      if (res.ok) {
        const json = await res.json();
        return json.data[0].url;
      }
      throw new Error("DALL-E 2 failed");
    } catch (err2) {
      console.warn("[generateDalleImage] DALL-E modellari mavjud emas. Pollinations AI bepul premium generatoriga o'tilmoqda...", err2.message);
      // 3. Pollinations AI bepul generatoridan rasm olamiz (har doim ishlaydi)
      const seed = Math.floor(Math.random() * 1000000);
      const fallbackUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=1024&height=1024&nologo=true&seed=${seed}`;
      return fallbackUrl;
    }
  }
}

function isSheetActionMessage(botName, text, msg) {
  if (botName !== "Qarzdorlik_Bot") return false;
  if (!text) return false;
  
  const lowerMsg = text.toLowerCase().trim();
  const isSheetCommand = lowerMsg.includes("qosh") || lowerMsg.includes("qo'sh") ||
                         lowerMsg.includes("ochir") || lowerMsg.includes("o'chir") ||
                         lowerMsg.includes("almashtir") || lowerMsg.includes("o'zgartir") ||
                         lowerMsg.includes("o'zgartirish") || lowerMsg.includes("bekor qil") ||
                         lowerMsg.includes("ok") || lowerMsg.includes("tasdiq") ||
                         /\bM-\d+\b/i.test(text) ||
                         /\b\d{9,12}\b/.test(text.replace(/[\s+-]/g, "")) ||
                         /\b\d{2}\.\d{2}\.\d{4}\b/.test(text);

  if (isSheetCommand) {
    if (msg.reply_to_message) {
      const replyText = msg.reply_to_message.text || msg.reply_to_message.caption || "";
      const isRelevantReply = replyText.includes("Yangi Buyurtma Keldi") || replyText.includes("Tasdiqlash kutilmoqda") ||
                              replyText.includes("raqamli buyurtma") || replyText.includes("Google Sheets-ga") ||
                              /M-\d+/i.test(replyText);
      if (isRelevantReply) return true;
    }
    if (/M-\d+/i.test(text)) return true;
  }
  
  return false;
}

async function parseSheetActionWithClaude(text, replyText = "") {
  const systemPrompt = `Sen Google Sheets jadvalidagi Buyurtmalar va Qarzdorlar varaqlarini tahrirlovchi buyruqlarni tahlil qiluvchi aqlli yordamchisan.
Foydalanuvchi quyidagi xabarni yozdi:
"${text}"

Foydalanuvchi reply qilgan (javob yozgan) xabar matni (agar bo'lsa):
"${replyText}"

Jadval ustunlari:
- № (mijozId)
- sana (Sana)
- ism (Mijoz Ismi)
- telefon (Telefon)
- shahar (Shahar)
- jamiSumma (Jami Summa)
- mahsulot (Mahsulot)
- holat (Holat)
- tolovHolati (Oxirgi Aloqa / tolovHolati)
- keyingiTolovSanasi (Muddati / keyingiTolovSanasi)
- masulMenejer (Mas'ul Menejer)

Vazifang — foydalanuvchi bajarmoqchi bo'lgan amalni aniqlash:
1. Yangi ma'lumotni jadvalga qo'shish (action = "ADD").
2. Mavjud qatorni o'chirish (action = "DELETE").
3. Mavjud qatorni o'zgartirish (action = "UPDATE").
4. Hech qanday jadval amali bajarilmasligi kerak bo'lsa (action = "NONE").

Qoidalar:
- Agar foydalanuvchi "qo'sh", "qosh", "qo'shish", "yoz", "ok", "tasdiq", "tasdiqlayman" deb yozsa, action "ADD" bo'ladi.
- Agar foydalanuvchi "o'chir", "ochir", "o'chirish", "bekor qil", "udalit" deb yozsa:
  - Agar u allaqachon qo'shilgan buyurtma/qarzdor xabariga reply qilgan bo'lsa, xabardan "M-123" yoki "M123" kabi ID-ni topib id: "123" deb ol.
  - Agar u shunchaki "M-12 ni o'chir" yoki "12-qatorni o'chir" deb yozgan bo'lsa, id: "12".
  - Action "DELETE" bo'ladi.
- Agar foydalanuvchi raqamni almashtirish, sanani o'zgartirish yoki boshqa o'zgarishni yozgan bo'lsa (masalan: "telefonini +998901112233 ga almashtir" yoki "sanasini 25.07.2026 ga o'zgartir" yoki reply qilib shunchaki yangi telefon/sana yozsa):
  - ID-ni aniqla (reply qilingan xabardan yoki foydalanuvchi xabarining o'zidan).
  - Yangi qiymatlarni updates obyektiga joyla.
  - Telefon raqam kelsa, uni "telefon": "+998XXXXXXXXX" formatida saqla.
  - Sana kelsa (masalan 25.07.2026), updates.sana yoki updates.keyingiTolovSanasi (muddati/qayta chiqish) sifatida aniqlab joyla.
  - Summa o'zgarsa, updates.jamiSumma ga son ko'rinishida yoz.
  - Action "UPDATE" bo'ladi.

Javobni faqat va faqat quyidagi JSON formatda qaytar (boshqa hech qanday izoh yoki matn yozma, orqa fondagi \`\`\`json teglarni ham qo'shma):
{
  "action": "ADD" | "DELETE" | "UPDATE" | "NONE",
  "sheet": "Buyurtmalar" | "Qarzdorlar", // Agar matnda qarzdorlik/qarzdor/moliya/nasiya haqida so'z ketgan bo'lsa "Qarzdorlar", aks holda default "Buyurtmalar".
  "id": "123" (son yoki string ko'rinishidagi ID, №),
  "updates": {
    "sana": "DD.MM.YYYY",
    "ism": "...",
    "telefon": "...",
    "shahar": "...",
    "jamiSumma": 12345, // son ko'rinishida
    "mahsulot": "...",
    "holat": "...",
    "keyingiTolovSanasi": "DD.MM.YYYY"
  }
}`;

  const { json } = await callClaude(
    systemPrompt,
    JSON.stringify({ text, replyText }),
    { expectJson: true, maxTokens: 800 }
  );
  return json;
}

async function processOfficeGroupSheetAction(botInstance, chatId, msg, text, replyText) {
  const typingMsg = await botInstance.sendMessage(chatId, "⏳ <b>Google Sheets: So'rov tahlil qilinmoqda...</b>", {
    parse_mode: "HTML",
    reply_to_message_id: msg.message_id
  });

  try {
    const { getOrdersSheetName, getQarzdorlikSheetName, appendRow, deleteRow, updateRow, readRows } = require("./googleSheets.client");
    
    // Call Claude to parse the action
    const aiAction = await parseSheetActionWithClaude(text, replyText);
    console.log("[AI Sheets Action Parser Results]:", aiAction);

    if (!aiAction || aiAction.action === "NONE") {
      await botInstance.editMessageText("❓ Noma'lum buyruq. Google Sheets ustida hech qanday amal bajarilmadi.", {
        chat_id: chatId,
        message_id: typingMsg.message_id
      });
      return;
    }

    const sheetName = aiAction.sheet === "Qarzdorlar" ? getQarzdorlikSheetName() : getOrdersSheetName();

    if (aiAction.action === "ADD") {
      let orderData = parsePendingOrderMessage(replyText);
      if (!orderData) {
        orderData = {
          ism: aiAction.updates?.ism || "Noma'lum",
          telefon: aiAction.updates?.telefon || "",
          shahar: aiAction.updates?.shahar || "",
          jamiSumma: aiAction.updates?.jamiSumma || "",
          mahsulot: aiAction.updates?.mahsulot || "",
          keyingiTolovSanasi: aiAction.updates?.keyingiTolovSanasi || "",
          sana: new Date().toLocaleDateString("ru-RU"),
          holat: "yangi"
        };
      }

      if (aiAction.updates) {
        Object.keys(aiAction.updates).forEach(key => {
          if (aiAction.updates[key]) {
            orderData[key] = aiAction.updates[key];
          }
        });
      }

      orderData.masulMenejer = msg.from ? (msg.from.first_name || msg.from.username) : "Guruh";

      const newId = await appendRow(sheetName, orderData);
      
      const resText = `✅ <b>M-${newId} raqamli buyurtma muvaffaqiyatli "${sheetName}" varag'iga qo'shildi!</b>\n\n` +
                      `👤 <b>Mijoz:</b> ${orderData.ism}\n` +
                      `📞 <b>Telefon:</b> ${orderData.telefon}\n` +
                      `💰 <b>Summa:</b> ${orderData.jamiSumma} so'm\n` +
                      `⏳ <b>Muddati:</b> ${orderData.keyingiTolovSanasi}`;
                      
      await botInstance.editMessageText(resText, {
        chat_id: chatId,
        message_id: typingMsg.message_id,
        parse_mode: "HTML"
      });
      
    } else if (aiAction.action === "DELETE") {
      if (!aiAction.id) {
        throw new Error("O'chirish uchun buyurtma/mijoz ID raqami aniqlanmadi (masalan: M-12).");
      }
      
      const cleanId = aiAction.id.toString().replace(/M-/i, "").trim();
      await deleteRow(sheetName, cleanId);
      
      await botInstance.editMessageText(`❌ <b>M-${cleanId} raqamli qator "${sheetName}" varag'idan butunlay o'chirildi!</b>`, {
        chat_id: chatId,
        message_id: typingMsg.message_id,
        parse_mode: "HTML"
      });

    } else if (aiAction.action === "UPDATE") {
      if (!aiAction.id) {
        throw new Error("O'zgartirish uchun buyurtma/mijoz ID raqami aniqlanmadi (masalan: M-12).");
      }
      
      const isPendingReply = replyText.includes("Yangi Buyurtma Keldi") || replyText.includes("Tasdiqlash kutilmoqda");
      if (isPendingReply && msg.reply_to_message) {
        const replyMsgId = msg.reply_to_message.message_id;
        const cachedOrder = pendingOrders[replyMsgId];
        if (cachedOrder && aiAction.updates) {
          Object.keys(aiAction.updates).forEach(key => {
            if (aiAction.updates[key]) {
              cachedOrder[key] = aiAction.updates[key];
            }
          });
          
          const textToShow = `📦 <b>Yangi Buyurtma Keldi (Tahrirlandi - Tasdiqlash kutilmoqda):</b>\n\n` +
                             `👤 <b>Mijoz:</b> ${cachedOrder.ism}\n` +
                             `📞 <b>Telefon:</b> ${cachedOrder.telefon}\n` +
                             `📍 <b>Shahar:</b> ${cachedOrder.shahar}\n` +
                             `💰 <b>Summa:</b> ${cachedOrder.jamiSumma} so'm\n` +
                             `📦 <b>Mahsulot:</b> ${cachedOrder.mahsulot}\n` +
                             `⏳ <b>Muddati:</b> ${cachedOrder.keyingiTolovSanasi}\n\n` +
                             `<i>Ushbu buyurtmani Google Sheets-ga qo'shish uchun ushbu xabarga reply qilib <b>"qosh"</b> deb yozing.</i>`;
                             
          await botInstance.editMessageText(textToShow, {
            chat_id: chatId,
            message_id: replyMsgId,
            parse_mode: "HTML"
          });
          
          await botInstance.editMessageText("✏️ <b>Kutilayotgan buyurtma ma'lumotlari tahrirlandi!</b> Tasdiqlash uchun endi \"qosh\" deb yozishingiz mumkin.", {
            chat_id: chatId,
            message_id: typingMsg.message_id,
            parse_mode: "HTML"
          });
          return;
        }
      }

      const cleanId = aiAction.id.toString().replace(/M-/i, "").trim();
      
      const rows = await readRows(sheetName);
      const originalRow = rows.find(r => r.mijozId && r.mijozId.toString().trim() === cleanId);
      if (!originalRow) {
        throw new Error(`M-${cleanId} topilmadi.`);
      }

      await updateRow(sheetName, cleanId, aiAction.updates);
      
      let updateReport = `✏️ <b>M-${cleanId} qatori ma'lumotlari muvaffaqiyatli o'zgartirildi ("${sheetName}"):</b>\n\n`;
      Object.keys(aiAction.updates).forEach(key => {
        if (aiAction.updates[key]) {
          updateReport += `• <b>${key}:</b> <s>${originalRow[key] || 'bo\'sh'}</s> ➡️ <b>${aiAction.updates[key]}</b>\n`;
        }
      });
      
      await botInstance.editMessageText(updateReport, {
        chat_id: chatId,
        message_id: typingMsg.message_id,
        parse_mode: "HTML"
      });
    }

  } catch (err) {
    console.error("[processOfficeGroupSheetAction Error]", err);
    await botInstance.editMessageText(`❌ <b>Xatolik yuz berdi:</b>\n<code>${err.message}</code>`, {
      chat_id: chatId,
      message_id: typingMsg.message_id,
      parse_mode: "HTML"
    });
  }
}

function parsePendingOrderMessage(text) {
  if (!text) return null;
  if (!text.includes("Yangi Buyurtma Keldi") && !text.includes("Tasdiqlash kutilmoqda")) {
    return null;
  }

  const ismMatch = text.match(/(?:Mijoz|👤\s*Mijoz):\s*([^\n]+)/i);
  const telefonMatch = text.match(/(?:Telefon|📞\s*Telefon):\s*([^\n]+)/i);
  const shaharMatch = text.match(/(?:Shahar|📍\s*Shahar):\s*([^\n]+)/i);
  const summaMatch = text.match(/(?:Summa|💰\s*Summa):\s*([^\n]+)/i);
  const mahsulotMatch = text.match(/(?:Mahsulot|📦\s*Mahsulot):\s*([^\n]+)/i);
  const muddatiMatch = text.match(/(?:Muddati|⏳\s*Muddati):\s*([^\n]+)/i);

  const summaLine = summaMatch ? summaMatch[1].trim() : "";
  const jamiSumma = summaLine.replace(/so['`’‘]m|som|sum|сум|[\s]/gi, "");

  return {
    ism: ismMatch ? ismMatch[1].trim() : "",
    telefon: telefonMatch ? telefonMatch[1].trim() : "",
    shahar: shaharMatch ? shaharMatch[1].trim() : "",
    jamiSumma: jamiSumma,
    mahsulot: mahsulotMatch ? mahsulotMatch[1].trim() : "",
    keyingiTolovSanasi: muddatiMatch ? muddatiMatch[1].trim() : "",
    sana: new Date().toLocaleDateString("ru-RU"),
    holat: "yangi",
  };
}

module.exports = { initTelegramBot, sendCeoQarzdorlikPrompt };
