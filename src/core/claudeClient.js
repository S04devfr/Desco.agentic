/**
 * Markazlashgan LLM API wrapper.
 * Anthropic Claude yoki OpenAI API key borligiga qarab avtomatik moslashadi.
 * Agar faqat OPENAI_API_KEY kiritilgan bo'lsa, OpenAI gpt-4o modeliga yo'naltiriladi.
 */

const ANTHROPIC_URL = "https://api.anthropic.com/v1/messages";
const CLAUDE_MODEL = process.env.CLAUDE_MODEL || "claude-3-5-sonnet-latest";

const OPENAI_URL = "https://api.openai.com/v1/chat/completions";
const OPENAI_MODEL = process.env.OPENAI_MODEL || "gpt-4o";

const { updateAgentAction } = require("./logger");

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
  updateAgentAction("🧠 Claude'ga so'rov");
  const { maxTokens = 1500, expectJson = true } = opts;
  const started = Date.now();

  // Agar faqat OpenAI API key sozlangan bo'lsa
  if (process.env.OPENAI_API_KEY && !process.env.ANTHROPIC_API_KEY) {
    return callOpenAI(systemPrompt, userMessage, { maxTokens, expectJson, started });
  }

  // Standart Anthropic oqimi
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
        model: CLAUDE_MODEL,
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

/** OpenAI orqali so'rov yuborish */
async function callOpenAI(systemPrompt, userMessage, opts) {
  updateAgentAction("🧠 Claude'ga so'rov");
  const { maxTokens, expectJson, started } = opts;

  const body = {
    model: OPENAI_MODEL,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userMessage }
    ],
    max_tokens: maxTokens,
  };

  if (expectJson) {
    body.response_format = { type: "json_object" };
  }

  const res = await fetch(OPENAI_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${process.env.OPENAI_API_KEY}`
    },
    body: JSON.stringify(body)
  });

  if (!res.ok) {
    const text = await res.text();
    throw new ClaudeCallError(`OpenAI API xato: ${res.status} ${text}`);
  }

  const data = await res.json();
  const raw = data.choices?.[0]?.message?.content || "";
  const usage = data.usage || {};

  let json = null;
  if (expectJson) {
    json = tryParseJson(raw);
  }

  return { raw, json, usage, latencyMs: Date.now() - started };
}

function tryParseJson(text) {
  if (!text) return null;
  const cleaned = text.replace(/```json|```/g, "").trim();
  try {
    return JSON.parse(cleaned);
  } catch (err) {
    console.error("⚠️ [JSON Parse Error] Matnni JSON qilib bo'lmadi:", err.message);
    console.error("--- Muammoli matn boshlanishi ---");
    console.error(text);
    console.error("--- Muammoli matn tugashi ---");
    return null;
  }
}

module.exports = { callClaude, ClaudeCallError };
