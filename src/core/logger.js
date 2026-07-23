const { prisma } = require("./prisma");
const crypto = require("crypto");
const { AsyncLocalStorage } = require("async_hooks");
const eventBus = require("./eventBus");

const agentStorage = new AsyncLocalStorage();

/**
 * Har bir agent chaqiruvini AgentLog jadvaliga yozadigan wrapper.
 * Real-time monitoring uchun eventBus orqali hodisalar tarqatadi.
 *
 * @param {string} agentName
 * @param {object} input
 * @param {Function} fn - async funksiya, output qaytaradi
 */
async function withAgentLog(agentName, input, fn) {
  const runId = crypto.randomUUID();
  const started = Date.now();

  // Boshlanish xabari
  eventBus.emit("agent_activity", {
    agentName,
    runId,
    status: "boshlandi",
    action: "🏃 Ishlamoqda...",
    timestamp: Date.now(),
  });

  return agentStorage.run({ agentName, runId }, async () => {
    try {
      const output = await fn();
      await safeLog({
        agentName,
        runId,
        input,
        output,
        status: "success",
        latencyMs: Date.now() - started,
      });

      // Tugash xabari
      eventBus.emit("agent_activity", {
        agentName,
        runId,
        status: "tugadi",
        action: "✅ Tugadi",
        timestamp: Date.now(),
      });

      return output;
    } catch (err) {
      await safeLog({
        agentName,
        runId,
        input,
        output: {},
        status: "error",
        latencyMs: Date.now() - started,
        errorMessage: err.message || String(err),
      });

      // Xatolik xabari
      eventBus.emit("agent_activity", {
        agentName,
        runId,
        status: "xato",
        action: "❌ Xato",
        errorMessage: err.message || String(err),
        timestamp: Date.now(),
      });

      throw err;
    }
  });
}

/**
 * Agent faoliyatining joriy amalini yangilaydi (masalan, Claude'ga so'rov, Sheets yozish va hk)
 */
function updateAgentAction(action) {
  const store = agentStorage.getStore();
  if (store) {
    eventBus.emit("agent_activity", {
      agentName: store.agentName,
      runId: store.runId,
      status: "boshlandi",
      action,
      timestamp: Date.now(),
    });
  }
}

async function safeLog(entry) {
  try {
    await prisma.agentLog.create({
      data: {
        agentName: entry.agentName,
        runId: entry.runId,
        input: entry.input,
        output: entry.output,
        status: entry.status,
        latencyMs: entry.latencyMs,
        errorMessage: entry.errorMessage || null,
      },
    });
  } catch (dbErr) {
    console.error("[AgentLog yozib bo'lmadi]", entry.agentName, dbErr.message);
    console.error("Log tarkibi:", JSON.stringify(entry));
  }
}

module.exports = { withAgentLog, agentStorage, updateAgentAction };
