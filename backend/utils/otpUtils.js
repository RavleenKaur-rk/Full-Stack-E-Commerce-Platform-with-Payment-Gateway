const crypto = require("crypto");

// Generate a secure 6-digit OTP
const generateOTP = () => {
  return crypto.randomInt(100000, 1000000).toString();
};

// Generate a unique challenge ID
const generateChallengeId = () => {
  return crypto.randomBytes(16).toString("hex");
};

// Hash OTP using HMAC-SHA256
const hashOTP = (otp, challengeId) => {
  const secret = process.env.OTP_SECRET;

  if (!secret || !/^[a-f0-9]{64}$/i.test(secret)) {
    throw new Error("Invalid OTP_SECRET configuration");
  }

  if (!/^\d{6}$/.test(String(otp))) {
    throw new Error("Invalid OTP format");
  }

  if (!/^[a-f0-9]{32}$/i.test(challengeId)) {
    throw new Error("Invalid OTP challenge ID");
  }

  return crypto
    .createHmac("sha256", Buffer.from(secret, "hex"))
    .update(`${challengeId}:${otp}`)
    .digest("hex");
};

// Verify OTP securely
const verifyOTP = (enteredOTP, storedHash, challengeId) => {
  if (!/^\d{6}$/.test(String(enteredOTP))) {
    return false;
  }

  if (!/^[a-f0-9]{64}$/i.test(storedHash)) {
    return false;
  }

  const enteredHash = hashOTP(enteredOTP, challengeId);

  return crypto.timingSafeEqual(
    Buffer.from(enteredHash, "hex"),
    Buffer.from(storedHash, "hex")
  );
};

// Calculate OTP expiry time
const getOTPExpiry = () => {
  const minutes = Number(process.env.OTP_EXPIRY_MINUTES || 5);

  if (!Number.isFinite(minutes) || minutes <= 0) {
    throw new Error("Invalid OTP expiry configuration");
  }

  return new Date(Date.now() + minutes * 60 * 1000);
};

module.exports = {
  generateOTP,
  generateChallengeId,
  hashOTP,
  verifyOTP,
  getOTPExpiry
};