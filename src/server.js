require("dotenv").config();
const express = require("express");
const path = require("path");

const webhooksRoutes = require("./routes/webhooks.routes");
const dashboardRoutes = require("./routes/dashboard.routes");
const { scheduleSupervayzer } = require("./agents/supervayzer/supervayzer.cron");
const { scheduleQarzdorlik } = require("./agents/qarzdorlik/qarzdorlik.cron");
const { scheduleRivojlantirish } = require("./agents/rivojlantirish/rivojlantirish.cron");
const { scheduleCeo } = require("./agents/ceo/ceo.cron");
const { initTelegramBot } = require("./integrations/telegramBot.service");

const { basicAuth } = require("./middleware/auth");

const app = express();
app.use(
  express.json({
    verify: (req, res, buf) => {
      req.rawBody = buf;
    },
  })
);

// EJS shablonlarini sozlash
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "../views"));

app.get("/health", (req, res) => res.json({ ok: true, service: "hunter-ai" }));
app.use("/webhooks", webhooksRoutes);
app.use("/agents", webhooksRoutes);
app.use("/dashboard", basicAuth);
app.use("/", dashboardRoutes);

const PORT = process.env.PORT || 8787;

const http = require("http");
const server = http.createServer(app);
const { attachLiveOffice } = require("./integrations/liveOffice.server");

attachLiveOffice(server);

server.listen(PORT, () => {
  console.log(`Hunter AI ${PORT}-portda ishga tushdi.`);
  
  // Interaktiv Telegram Botni ishga tushiramiz
  initTelegramBot();

  if (process.env.NODE_ENV === "production") {
    scheduleSupervayzer();
    scheduleQarzdorlik();
    scheduleRivojlantirish();
    scheduleCeo();
    console.log("Barcha cron jadval yoqildi (production rejimi).");
  } else {
    console.log(
      "Dev rejimida cron avtomatik yoqilmadi. Sinash uchun: POST /agents/manual/<agent>?dryRun=true"
    );
  }
});

module.exports = app;
