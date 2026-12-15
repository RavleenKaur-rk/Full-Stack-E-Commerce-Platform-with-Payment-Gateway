const crypto = require("crypto");

const REFRESH_TOKEN_LIFETIME_MS =
  7 * 24 * 60 * 60 * 1000;

const ACCESS_TOKEN_LIFETIME = "15m";

const REFRESH_COOKIE_NAME = "veloraRefreshToken";

function generateRefreshToken() {
  return crypto.randomBytes(48).toString("hex");
}

function hashRefreshToken(token) {
  return crypto
    .createHash("sha256")
    .update(token)
    .digest("hex");
}

function generateTokenFamily() {
  return crypto.randomUUID();
}

function isValidRefreshToken(token) {
  return (
    typeof token === "string" &&
    /^[a-f0-9]{96}$/.test(token)
  );
}

function getRefreshExpiry() {
  return new Date(
    Date.now() + REFRESH_TOKEN_LIFETIME_MS
  );
}

module.exports = {
  REFRESH_TOKEN_LIFETIME_MS,
  ACCESS_TOKEN_LIFETIME,
  REFRESH_COOKIE_NAME,
  generateRefreshToken,
  hashRefreshToken,
  generateTokenFamily,
  isValidRefreshToken,
  getRefreshExpiry
};
