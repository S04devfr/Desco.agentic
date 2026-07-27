// Set environment variables for testing before loading the module
process.env.HUNTER_INTERNAL_SECRET = "test-secret-key";
process.env.INSTAGRAM_META_APP_SECRET = "test-app-secret";

const test = require("node:test");
const assert = require("node:assert");
const crypto = require("crypto");
const { basicAuth, tokenAuth, verifyInstagramSignature } = require("../src/middleware/auth");

test("Basic Auth - header bo'lmasa 401 qaytaradi", () => {
  const req = { headers: {} };
  let statusSet = null;
  let sentText = null;
  let headersSet = {};

  const res = {
    setHeader(name, value) {
      headersSet[name] = value;
    },
    status(code) {
      statusSet = code;
      return {
        send(text) {
          sentText = text;
        }
      };
    }
  };

  let nextCalled = false;
  const next = () => {
    nextCalled = true;
  };

  basicAuth(req, res, next);

  assert.strictEqual(nextCalled, false);
  assert.strictEqual(statusSet, 401);
  assert.ok(headersSet["WWW-Authenticate"].includes("Basic"));
});

test("Basic Auth - to'g'ri credentials bo'lsa next() chaqiriladi", () => {
  const token = Buffer.from("admin:test-secret-key").toString("base64");
  const req = {
    headers: {
      authorization: `Basic ${token}`
    }
  };

  const res = {
    setHeader(name, value) {},
    status(code) {
      return {
        send(text) {}
      };
    }
  };

  let nextCalled = false;
  const next = () => {
    nextCalled = true;
  };

  basicAuth(req, res, next);

  assert.strictEqual(nextCalled, true);
});

test("Token Auth - api key bo'lmasa 401 qaytaradi", () => {
  const req = { headers: {}, query: {} };
  let statusSet = null;
  let jsonSent = null;

  const res = {
    status(code) {
      statusSet = code;
      return {
        json(data) {
          jsonSent = data;
        }
      };
    }
  };

  let nextCalled = false;
  const next = () => {
    nextCalled = true;
  };

  tokenAuth(req, res, next);

  assert.strictEqual(nextCalled, false);
  assert.strictEqual(statusSet, 401);
  assert.ok(jsonSent.error.includes("topilmadi"));
});

test("Token Auth - to'g'ri api key bo'lsa next() chaqiriladi", () => {
  const req = {
    headers: {
      "x-api-key": "test-secret-key"
    },
    query: {}
  };

  const res = {
    status(code) {
      return {
        json(data) {}
      };
    }
  };

  let nextCalled = false;
  const next = () => {
    nextCalled = true;
  };

  tokenAuth(req, res, next);

  assert.strictEqual(nextCalled, true);
});

test("Instagram Signature Verification - to'g'ri signature bo'lsa next() chaqiriladi", () => {
  const payload = JSON.stringify({ event: "message" });
  const hash = crypto
    .createHmac("sha256", "test-app-secret")
    .update(payload)
    .digest("hex");

  const req = {
    headers: {
      "x-hub-signature-256": `sha256=${hash}`
    },
    body: { event: "message" },
    rawBody: Buffer.from(payload)
  };

  const res = {
    status(code) {
      return {
        send(data) {}
      };
    }
  };

  let nextCalled = false;
  const next = () => {
    nextCalled = true;
  };

  verifyInstagramSignature(req, res, next);

  assert.strictEqual(nextCalled, true);
});
