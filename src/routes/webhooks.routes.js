const express = require("express");
const router = express.Router();

const { tokenAuth, verifyInstagramSignature } = require("../middleware/auth");

const {
  verifyWebhookController,
  receiveMessageController,
} = require("../agents/instagramDm/instagramDm.controller");
const { generateController } = require("../agents/dizayner/dizayner.controller");

const { runSupervayzer } = require("../agents/supervayzer/supervayzer.service");
const { runTrener } = require("../agents/trener/trener.service");
const { runQarzdorlik } = require("../agents/qarzdorlik/qarzdorlik.service");
const { runRivojlantirish } = require("../agents/rivojlantirish/rivojlantirish.service");
const { runCeo } = require("../agents/ceo/ceo.service");

// --- Instagram DM webhook (Meta) ---
router.get("/instagram", verifyWebhookController);
router.post("/instagram", verifyInstagramSignature, receiveMessageController);

// --- Dizayner Agent — on-demand so'rov ---
router.post("/dizayner/generate", tokenAuth, generateController);

// --- Global check for manual routes ---
router.use("/manual", tokenAuth);

// --- Qo'lda ishga tushirish (test/demo uchun, --dry-run rejimida) ---
router.post("/manual/supervayzer", async (req, res) => {
  const dryRun = req.query.dryRun === "true";
  try {
    res.json(await runSupervayzer({ dryRun }));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/manual/trener", async (req, res) => {
  const dryRun = req.query.dryRun === "true";
  try {
    res.json(await runTrener({ dryRun }));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/manual/qarzdorlik", async (req, res) => {
  const dryRun = req.query.dryRun === "true";
  try {
    res.json(await runQarzdorlik({ dryRun }));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/manual/rivojlantirish", async (req, res) => {
  const dryRun = req.query.dryRun === "true";
  try {
    res.json(await runRivojlantirish({ dryRun }));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/manual/ceo", async (req, res) => {
  const dryRun = req.query.dryRun === "true";
  try {
    res.json(await runCeo({ dryRun }));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
