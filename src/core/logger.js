const { prisma } = require("./prisma");
const crypto = require("crypto");

/**
 * Har bir agent chaqiruvini AgentLog jadvaliga yozadigan wrapper.
 * Muvaffaqiyatli ham, xato ham — hech biri "jim" qolmaydi.
 *
 * @param {string} agentName
 * @param {object} input
 * @param {Function} fn - async funksiya, output qaytaradi
 */
async function withAgentLog(agentName, input, fn) {
  const runId = crypto.randomUUID();
  const started = Date.now();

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
    throw err;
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
    // DB o'zi ishlamasa ham, hech bo'lmasa konsolga yozamiz — jarayon to'xtamaydi.
    console.error("[AgentLog yozib bo'lmadi]", entry.agentName, dbErr.message);
    console.error("Log tarkibi:", JSON.stringify(entry));
  }
}

module.exports = { withAgentLog };
