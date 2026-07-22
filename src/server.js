require("dotenv").config();
const express = require("express");

const webhooksRoutes = require("./routes/webhooks.routes");
const { scheduleSupervayzer } = require("./agents/supervayzer/supervayzer.cron");
const { scheduleQarzdorlik } = require("./agents/qarzdorlik/qarzdorlik.cron");
const { scheduleRivojlantirish } = require("./agents/rivojlantirish/rivojlantirish.cron");
const { scheduleCeo } = require("./agents/ceo/ceo.cron");

const app = express();
app.use(express.json());

app.get("/health", (req, res) => res.json({ ok: true, service: "hunter-ai" }));
app.use("/webhooks", webhooksRoutes);
app.use("/agents", webhooksRoutes); // /agents/manual/... va /agents/dizayner/generate uchun ham qulay yo'l

const PORT = process.env.PORT || 8787;
app.listen(PORT, () => {
  console.log(`Hunter AI ${PORT}-portda ishga tushdi.`);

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
