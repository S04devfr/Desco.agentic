/**
 * Desco CRM bilan integratsiya — faqat kerakli, scope'langan endpoint'lar.
 * TODO(Mirabbos): haqiqiy Desco CRM route nomlarini shu yerga moslang
 * (masalan /api/deals?since=... kabi). Hozircha URL va token .env'dan
 * kelmasa, MOCK ma'lumot qaytariladi — shu bilan qolgan agentlarni
 * haqiqiy CRM ulanmasdan turib ham sinab ko'rish mumkin.
 */

const BASE_URL = process.env.DESCO_CRM_API_URL;
const TOKEN = process.env.DESCO_CRM_SERVICE_TOKEN;

function isConfigured() {
  return Boolean(BASE_URL && TOKEN);
}

async function getRecentDeals({ sinceHours = 24 } = {}) {
  if (!isConfigured()) {
    return mockDeals();
  }
  const res = await fetch(
    `${BASE_URL}/deals?sinceHours=${sinceHours}&fields=id,status,createdAt,updatedAt,ownerName,source,lostReason`,
    { headers: { Authorization: `Bearer ${TOKEN}` } }
  );
  if (!res.ok) throw new Error(`Desco CRM /deals xato: ${res.status}`);
  return res.json();
}

async function getRecentCalls({ sinceHours = 24 } = {}) {
  if (!isConfigured()) {
    return mockCalls();
  }
  const res = await fetch(
    `${BASE_URL}/calls?sinceHours=${sinceHours}&fields=id,dealId,managerName,durationSec,outcome`,
    { headers: { Authorization: `Bearer ${TOKEN}` } }
  );
  if (!res.ok) throw new Error(`Desco CRM /calls xato: ${res.status}`);
  return res.json();
}

async function createLead({ name, phone, productInterest, source }) {
  if (!isConfigured()) {
    console.log("[MOCK] Yangi lead yaratildi:", { name, phone, productInterest, source });
    return { id: "mock-lead-id", status: "created" };
  }
  const res = await fetch(`${BASE_URL}/leads`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${TOKEN}`,
    },
    body: JSON.stringify({ name, phone, productInterest, source }),
  });
  if (!res.ok) throw new Error(`Desco CRM lead yaratishda xato: ${res.status}`);
  return res.json();
}

function mockDeals() {
  return [
    { id: "d1", status: "Yangi", createdAt: hoursAgo(6), ownerName: "Aziz", source: "facebook" },
    { id: "d2", status: "Bog'lanildi", createdAt: hoursAgo(2), ownerName: "Diyor", source: "telegram" },
    { id: "d3", status: "Yopildi-yutuq", createdAt: hoursAgo(20), ownerName: "Aziz", source: "facebook" },
  ];
}
function mockCalls() {
  return [{ id: "c1", dealId: "d1", managerName: "Aziz", durationSec: 45, outcome: "javob_bermadi" }];
}
function hoursAgo(h) {
  return new Date(Date.now() - h * 3600 * 1000).toISOString();
}

module.exports = { getRecentDeals, getRecentCalls, createLead, isConfigured };
