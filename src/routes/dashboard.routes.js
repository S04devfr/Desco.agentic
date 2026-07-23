const express = require("express");
const router = express.Router();
const { prisma } = require("../core/prisma");

router.get("/", (req, res) => {
  res.redirect("/dashboard");
});

router.get("/dashboard", async (req, res) => {
  try {
    const since = new Date(Date.now() - 24 * 3600 * 1000);

    // 1. Ochiq muammolar va faol topshiriqlar
    const issues = await prisma.agentIssue.findMany({
      where: { status: "ochiq" },
      orderBy: { createdAt: "desc" }
    });

    const tasks = await prisma.agentTask.findMany({
      where: { status: "berildi" },
      orderBy: { createdAt: "desc" }
    });

    // 2. Oxirgi agent loglari (top 50)
    const logs = await prisma.agentLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 50
    });

    // 3. CEO hisobotlari (top 5)
    const reports = await prisma.dailyReport.findMany({
      orderBy: { reportDate: "desc" },
      take: 5
    });

    // 4. Oxirgi 24 soatlik statistika
    const totalDms = await prisma.conversation.count({
      where: { updatedAt: { gte: since } }
    });

    const dmLogs = await prisma.agentLog.findMany({
      where: {
        agentName: "Instagram_DM_Agent",
        createdAt: { gte: since }
      }
    });
    const leadsGenerated = dmLogs.filter(log => log.output?.lead_detected).length;

    // 5. Agentlarning holati
    const agentsConfig = [
      { key: "Supervayzer_Agent", name: "Supervayzer" },
      { key: "Trener_Agent", name: "Trener" },
      { key: "Qarzdorlik_Agent", name: "Qarzdorlik" },
      { key: "Rivojlantirish_Agent", name: "Rivojlantirish" },
      { key: "CEO_Agent", name: "CEO Hisobot" },
      { key: "Instagram_DM_Agent", name: "Instagram DM" },
      { key: "Dizayner_Agent", name: "Dizayner" }
    ];

    const agents = [];
    for (const conf of agentsConfig) {
      const lastRun = await prisma.agentLog.findFirst({
        where: { agentName: conf.key },
        orderBy: { createdAt: "desc" }
      });

      let statusClass = "status-offline";
      if (lastRun) {
        statusClass = lastRun.status === "success" ? "status-online" : "status-error";
      }

      agents.push({
        name: conf.name,
        lastRun,
        statusClass
      });
    }

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayLogsCount = await prisma.agentLog.count({
      where: {
        createdAt: { gte: todayStart }
      }
    });

    res.render("dashboard", {
      issues,
      tasks,
      logs,
      reports,
      agents,
      stats: {
        totalDms,
        leadsGenerated,
        todayLogsCount
      }
    });

  } catch (err) {
    console.error("[Dashboard Render Error]", err);
    res.status(500).send(`Ichki server xatosi: ${err.message}`);
  }
});

router.get("/api/stats/today", async (req, res) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const count = await prisma.agentLog.count({
      where: {
        createdAt: { gte: today }
      }
    });

    res.json({ todayLogsCount: count });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
