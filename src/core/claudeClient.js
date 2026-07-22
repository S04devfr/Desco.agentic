/**
 * Markazlashgan Claude API wrapper.
 * Barcha 7 agent shu funksiya orqali Claude API'ga murojaat qiladi —
 * shunda retry, xato boshqaruvi va JSON-parse logikasi bir joyda bo'ladi.
 */

const ANTHROPIC_URL = "https://api.anthropic.com/v1/messages";
const MODEL = process.env.CLAUDE_MODEL || "claude-sonnet-4-6";

class ClaudeCallError extends Error {
  constructor(message, cause) {
    super(message);
    this.name = "ClaudeCallError";
    this.cause = cause;
  }
}

/**
 * @param {string} systemPrompt - agentning to'liq system prompti
 * @param {string} userMessage - shu chaqiruv uchun aniq input (odatda JSON.stringify qilingan ma'lumot)
 * @param {object} opts
 * @param {number} [opts.maxTokens=1500]
 * @param {boolean} [opts.expectJson=true] - true bo'lsa, javob avtomatik JSON.parse qilinadi
 * @returns {Promise<{raw: string, json: object|null, usage: object, latencyMs: number}>}
 */
async function callClaude(systemPrompt, userMessage, opts = {}) {
  const { maxTokens = 1500, expectJson = true } = opts;
  const started = Date.now();

  const doRequest = async (extraInstruction) => {
    const messages = [
      {
        role: "user",
        content: extraInstruction
          ? `${userMessage}\n\n${extraInstruction}`
          : userMessage,
      },
    ];

    const res = await fetch(ANTHROPIC_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": process.env.ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: maxTokens,
        system: systemPrompt,
        messages,
      }),
    });

    if (!res.ok) {
      const text = await res.text();
      throw new ClaudeCallError(`Claude API xato: ${res.status} ${text}`);
    }
    return res.json();
  };

  let data;
  try {
    data = await doRequest();
  } catch (err) {
    throw new ClaudeCallError("Claude API chaqiruvi muvaffaqiyatsiz", err);
  }

  const textBlock = (data.content || []).find((b) => b.type === "text");
  const raw = textBlock ? textBlock.text : "";

  let json = null;
  if (expectJson) {
    json = tryParseJson(raw);
    if (json === null) {
      // Bitta marta, qat'iyroq instruksiya bilan qayta so'raymiz.
      const retryData = await doRequest(
        "MUHIM: javobingda FAQAT JSON bo'lsin — hech qanday izoh, hech qanday ```json belgilari, hech qanday qo'shimcha matn yo'q."
      );
      const retryTextBlock = (retryData.content || []).find(
        (b) => b.type === "text"
      );
      const retryRaw = retryTextBlock ? retryTextBlock.text : "";
      json = tryParseJson(retryRaw);
      return {
        raw: retryRaw,
        json,
        usage: retryData.usage,
        latencyMs: Date.now() - started,
      };
    }
  }

  return { raw, json, usage: data.usage, latencyMs: Date.now() - started };
}

function tryParseJson(text) {
  if (!text) return null;
  const cleaned = text.replace(/```json|```/g, "").trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    return null;
  }
}

module.exports = { callClaude, ClaudeCallError };
