const crypto = require("crypto");

const HUNTER_INTERNAL_SECRET = process.env.HUNTER_INTERNAL_SECRET || "desco-agent-secret-key";

/**
 * Constant-time comparison helper to mitigate timing attacks.
 */
function safeCompare(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Basic Authentication middleware for internal Dashboard protection.
 */
function basicAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader) {
    res.setHeader("WWW-Authenticate", 'Basic realm="Hunter AI Dashboard"');
    return res.status(401).send("Kirish taqiqlangan: Login va parol kiritilishi shart.");
  }

  try {
    const token = authHeader.split(" ")[1];
    const decoded = Buffer.from(token, "base64").toString("utf8");
    const [username, password] = decoded.split(":");

    const expectedUser = "admin";
    const expectedPass = HUNTER_INTERNAL_SECRET;

    // Use safeCompare to avoid timing attacks
    if (safeCompare(username, expectedUser) && safeCompare(password, expectedPass)) {
      return next();
    }
  } catch (err) {
    console.error("[Auth Middleware] Basic Auth parse xatosi:", err.message);
  }

  res.setHeader("WWW-Authenticate", 'Basic realm="Hunter AI Dashboard"');
  return res.status(401).send("Noto'g'ri login yoki parol.");
}

/**
 * Token Authentication middleware for protecting manual triggers and designer endpoints.
 */
function tokenAuth(req, res, next) {
  const apiKey = req.headers["x-api-key"] || req.query.apiKey;

  if (!apiKey) {
    return res.status(401).json({
      error: "Ruxsat etilmagan: Xavfsizlik kaliti (x-api-key header yoki apiKey query parameter) topilmadi."
    });
  }

  if (safeCompare(apiKey, HUNTER_INTERNAL_SECRET)) {
    return next();
  }

  return res.status(401).json({
    error: "Ruxsat etilmagan: Xato xavfsizlik kaliti kiritildi."
  });
}

/**
 * Meta/Instagram Webhook signature verification middleware.
 * Verifies that the payload actually comes from Meta.
 */
function verifyInstagramSignature(req, res, next) {
  const signature = req.headers["x-hub-signature-256"];
  const appSecret = process.env.INSTAGRAM_META_APP_SECRET;

  // If App Secret is not configured, warn and bypass to support development/mocking
  if (!appSecret) {
    console.warn("⚠️ [Meta Signature] INSTAGRAM_META_APP_SECRET sozlanmagan. Signature tekshiruvi o'tkazib yuborildi.");
    return next();
  }

  if (!signature) {
    console.error("❌ [Meta Signature] x-hub-signature-256 sarlavhasi topilmadi.");
    return res.status(401).send("Signature sarlavhasi topilmadi.");
  }

  try {
    const parts = signature.split("=");
    if (parts.length !== 2 || parts[0] !== "sha256") {
      return res.status(400).send("Noto'g'ri signature formati.");
    }
    const signatureHash = parts[1];

    const bodyPayload = req.rawBody || Buffer.from(JSON.stringify(req.body));
    const expectedHash = crypto
      .createHmac("sha256", appSecret)
      .update(bodyPayload)
      .digest("hex");

    if (crypto.timingSafeEqual(Buffer.from(signatureHash), Buffer.from(expectedHash))) {
      return next();
    }
  } catch (err) {
    console.error("[Meta Signature] Signature hisoblashda xato:", err.message);
  }

  console.error("❌ [Meta Signature] Meta Webhook signature tekshiruvi muvaffaqiyatsiz yakunlandi.");
  return res.status(401).send("Webhook signature mos kelmadi.");
}

module.exports = { basicAuth, tokenAuth, verifyInstagramSignature };
