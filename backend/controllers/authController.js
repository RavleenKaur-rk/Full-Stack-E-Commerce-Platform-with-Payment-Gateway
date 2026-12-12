const User = require("../models/User");
const OtpVerification = require("../models/OtpVerification");
const generateToken = require("../utils/generateToken");
const crypto = require("crypto");
const jwt = require("jsonwebtoken");

const {
  createEmailOTP,
  resendEmailOTP,
  verifyEmailOTP
} = require("../services/otpService");

const validEmail = email =>
  typeof email === "string" &&
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

const validPassword = password =>
  typeof password === "string" &&
  password.length >= 8 &&
  Buffer.byteLength(password, "utf8") <= 72;

const publicUser = user => ({
  id: user._id,
  name: user.name,
  email: user.email,
  phone: user.phone,
  role: user.role,
  isEmailVerified: user.isEmailVerified
});

const fail = (res, status, message) =>
  res.status(status).json({
    success: false,
    message
  });

const handleError = (res, error) => {
  const message = error.message || "";

  if (
    /request limit|cooldown|maximum otp|too many otp/i.test(message)
  ) {
    return fail(res, 429, message);
  }

  if (
    /incorrect otp|expired|invalid challenge|invalid otp|already been|not active|cannot be resent|challenge not found/i.test(message)
  ) {
    return fail(res, 400, message);
  }

  if (/challenge already exists/i.test(message)) {
    return fail(res, 409, message);
  }

  if (/otp delivery/i.test(message)) {
    return fail(
      res,
      503,
      "Unable to send OTP. Please try again later."
    );
  }

  console.error("Authentication operation failed:", error);

  return fail(res, 500, "Authentication operation failed");
};

// Create short-lived, purpose-specific verification session
const createPendingToken = (userId, purpose) =>
  jwt.sign(
    {
      sub: userId.toString(),
      purpose,
      type: "pending-auth"
    },
    process.env.JWT_SECRET,
    {
      algorithm: "HS256",
      expiresIn: "15m"
    }
  );

const readPendingToken = (token, purpose) => {
  if (typeof token !== "string") return null;

  try {
    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET,
      { algorithms: ["HS256"] }
    );

    if (
      decoded.type !== "pending-auth" ||
      decoded.purpose !== purpose
    ) {
      return null;
    }

    return decoded;
  } catch {
    return null;
  }
};

// Send OTP or recover an existing active challenge
const startOTP = async (user, purpose) => {
  const existing = await OtpVerification.findOne({
    userId: user._id,
    purpose,
    method: "email",
    status: "active",
    isUsed: false,
    expiresAt: { $gt: new Date() }
  });

  if (existing) {
    return {
      challengeId: existing.challengeId,
      purpose,
      method: "email",
      expiresAt: existing.expiresAt
    };
  }

  return createEmailOTP({
    userId: user._id,
    purpose
  });
};

// Start signup using email only
const registerUser = async (req, res) => {
  try {
    const { email } = req.body;

    if (!validEmail(email)) {
      return fail(res, 400, "Enter a valid email");
    }

    const normalizedEmail = email.trim().toLowerCase();

    let user = await User.findOne({
      email: normalizedEmail
    });

    if (user && user.isEmailVerified) {
      return fail(res, 409, "Email is already registered");
    }

    if (!user) {
      user = await User.create({
        name: "Pending Customer",
        email: normalizedEmail,
        password: crypto.randomBytes(32).toString("hex"),
        role: "customer",
        authProvider: "local",
        isEmailVerified: false
      });
    }

    if (
      !user.isActive ||
      user.role !== "customer" ||
      user.authProvider !== "local"
    ) {
      return fail(res, 403, "Registration unavailable");
    }

    const challenge = await startOTP(user, "signup");

    return res.status(200).json({
      success: true,
      message: "Check your email for the verification OTP",
      requiresOTP: true,
      pendingToken: createPendingToken(user._id, "signup"),
      ...challenge
    });

  } catch (error) {
    if (error.code === 11000) {
      return fail(res, 409, "Please retry registration");
    }

    return handleError(res, error);
  }
};

// Start login
const loginUser = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!validEmail(email) || !validPassword(password)) {
      return fail(res, 400, "Valid email and password required");
    }

    const user = await User.findOne({
      email: email.trim().toLowerCase()
    }).select("+password");

    if (!user || !(await user.comparePassword(password))) {
      return fail(res, 401, "Invalid email or password");
    }

    if (!user.isActive || !user.isEmailVerified) {
      return fail(res, 403, "Account unavailable or unverified");
    }

    const challenge = await startOTP(user, "login");

    return res.json({
      success: true,
      message: "Check your email for the login OTP",
      requiresOTP: true,
      pendingToken: createPendingToken(user._id, "login"),
      ...challenge
    });

  } catch (error) {
    return handleError(res, error);
  }
};

// Verify signup or login OTP
const verifyAuthOTP = async (req, res) => {
  try {
    const {
      challengeId,
      otp,
      purpose,
      pendingToken,
      name,
      password,
      phone
    } = req.body;

    if (!["signup", "login"].includes(purpose)) {
      return fail(res, 400, "Invalid verification purpose");
    }

    const pending = readPendingToken(pendingToken, purpose);

    if (!pending) {
      return fail(res, 401, "Verification session expired");
    }

    if (purpose === "signup") {
      if (
        typeof name !== "string" ||
        name.trim().length < 2 ||
        name.trim().length > 100 ||
        !validPassword(password)
      ) {
        return fail(res, 400, "Enter a valid name and password");
      }
    }

    const challenge = await OtpVerification.findOne({
      challengeId,
      userId: pending.sub,
      purpose,
      method: "email"
    });

    if (!challenge) {
      return fail(res, 400, "Invalid OTP challenge");
    }

    const result = await verifyEmailOTP({
      challengeId,
      otp,
      purpose
    });

    const user = await User.findById(result.userId);

    if (!user || !user.isActive) {
      return fail(res, 403, "Account unavailable");
    }

    if (purpose === "signup") {
      if (user.isEmailVerified || user.role !== "customer") {
        return fail(res, 409, "Account already registered");
      }

      user.name = name.trim();
      user.password = password;
      user.phone = typeof phone === "string" ? phone.trim() : "";
      user.isEmailVerified = true;
    }

    if (!user.isEmailVerified) {
      return fail(res, 403, "Email verification required");
    }

    user.lastLogin = new Date();

    await user.save();

    return res.json({
      success: true,
      message:
        purpose === "signup"
          ? "Registration successful"
          : "Login successful",
      token: generateToken(user._id),
      user: publicUser(user)
    });

  } catch (error) {
    return handleError(res, error);
  }
};

// Resend authentication OTP
const resendAuthOTP = async (req, res) => {
  try {
    const {
      challengeId,
      purpose,
      pendingToken
    } = req.body;

    const pending = readPendingToken(pendingToken, purpose);

    if (!pending) {
      return fail(res, 401, "Verification session expired");
    }

    const challenge = await OtpVerification.findOne({
      challengeId,
      userId: pending.sub,
      purpose,
      method: "email"
    });

    if (!challenge) {
      return fail(res, 400, "Invalid OTP challenge");
    }

    const result = await resendEmailOTP({
      challengeId,
      purpose
    });

    return res.json({
      success: true,
      message: "New OTP sent successfully",
      ...result
    });

  } catch (error) {
    return handleError(res, error);
  }
};

// Forgot password
const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;

    if (!validEmail(email)) {
      return fail(res, 400, "Enter a valid email");
    }

    const user = await User.findOne({
      email: email.trim().toLowerCase(),
      authProvider: "local",
      isEmailVerified: true,
      isActive: true
    });

    const purpose = "reset-password";

    // Generic response for unknown accounts
    if (!user) {
      return res.json({
        success: true,
        message: "If the account exists, an OTP will be sent",
        requiresOTP: true,
        challengeId: crypto.randomBytes(16).toString("hex"),
        pendingToken: createPendingToken(
          crypto.randomBytes(12).toString("hex"),
          purpose
        ),
        purpose
      });
    }

    const challenge = await startOTP(user, purpose);

    return res.json({
      success: true,
      message: "If the account exists, an OTP will be sent",
      requiresOTP: true,
      pendingToken: createPendingToken(user._id, purpose),
      ...challenge
    });

  } catch (error) {
    return handleError(res, error);
  }
};

// Reset password using OTP
const resetPassword = async (req, res) => {
  try {
    const {
      challengeId,
      otp,
      pendingToken,
      password
    } = req.body;

    const purpose = "reset-password";

    if (!validPassword(password)) {
      return fail(res, 400, "Password must contain at least 8 characters");
    }

    const pending = readPendingToken(pendingToken, purpose);

    if (!pending) {
      return fail(res, 401, "Reset session expired");
    }

    const challenge = await OtpVerification.findOne({
      challengeId,
      userId: pending.sub,
      purpose,
      method: "email"
    });

    if (!challenge) {
      return fail(res, 400, "Invalid or expired OTP");
    }

    const result = await verifyEmailOTP({
      challengeId,
      otp,
      purpose
    });

    const user = await User.findById(result.userId);

    if (
      !user ||
      !user.isActive ||
      !user.isEmailVerified ||
      user.authProvider !== "local"
    ) {
      return fail(res, 403, "Password reset unavailable");
    }

    user.password = password;

    await user.save();

    return res.json({
      success: true,
      message: "Password reset successful. Please login."
    });

  } catch (error) {
    return handleError(res, error);
  }
};

const getProfile = async (req, res) => {
  return res.json({
    success: true,
    user: publicUser(req.user)
  });
};

module.exports = {
  registerUser,
  loginUser,
  verifyAuthOTP,
  resendAuthOTP,
  forgotPassword,
  resetPassword,
  getProfile
};