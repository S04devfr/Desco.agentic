/**
 * Instagram Messaging API (Meta Graph API) integratsiyasi.
 * TODO(Mirabbos): Meta App Dashboard'da webhook subscribe qiling
 * (messages, messaging_postbacks) va INSTAGRAM_VERIFY_TOKEN'ni
 * shu yerdagi qiymat bilan bir xil qiling.
 */

const PAGE_TOKEN = process.env.INSTAGRAM_META_PAGE_TOKEN;
const VERIFY_TOKEN = process.env.INSTAGRAM_VERIFY_TOKEN;
const GRAPH_URL = "https://graph.facebook.com/v20.0/me/messages";

/** Meta webhook verifikatsiya so'rovini (GET) qayta ishlash */
function verifyWebhook(query) {
  const mode = query["hub.mode"];
  const token = query["hub.verify_token"];
  const challenge = query["hub.challenge"];
  if (mode === "subscribe" && token === VERIFY_TOKEN) {
    return { ok: true, challenge };
  }
  return { ok: false };
}

async function sendInstagramReply(recipientId, text) {
  if (!PAGE_TOKEN) {
    console.log("[MOCK Instagram] Yuborilishi kerak edi:", { recipientId, text });
    return { mocked: true };
  }
  const res = await fetch(`${GRAPH_URL}?access_token=${PAGE_TOKEN}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      recipient: { id: recipientId },
      message: { text },
    }),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Instagram javob yuborishda xato: ${res.status} ${body}`);
  }
  return res.json();
}

module.exports = { verifyWebhook, sendInstagramReply };
