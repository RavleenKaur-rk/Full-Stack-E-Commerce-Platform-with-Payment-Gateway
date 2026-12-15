const { sendEmail } = require("./emailService");

const sendOTPEmail = async (email, otp, purpose) => {
  const expiry = Number(process.env.OTP_EXPIRY_MINUTES || 5);

  const purposes = {
    signup: {
      subject: "VELORA - Verify Your Email",
      heading: "Verify your email",
      message: "complete your VELORA account registration"
    },
    login: {
      subject: "VELORA - Secure Login Verification",
      heading: "Verify your login",
      message: "securely log in to your VELORA account"
    },
    "admin-activation": {
      subject: "VELORA - Admin Account Activation",
      heading: "Activate your admin account",
      message: "securely activate your VELORA administrator account"
    },
    "reset-password": {
      subject: "VELORA - Password Reset Verification",
      heading: "Reset your password",
      message: "reset your VELORA account password"
    }
  };

  if (!Object.hasOwn(purposes, purpose)) {
    throw new Error("Invalid OTP purpose");
  }

  if (!/^\d{6}$/.test(String(otp))) {
    throw new Error("Invalid OTP format");
  }

  if (!Number.isFinite(expiry) || expiry <= 0) {
    throw new Error("Invalid OTP expiry configuration");
  }

  const content = purposes[purpose];

  const text = `
${purpose === "admin-activation" ? "Hello Administrator," : "Hello Customer,"}

Your VELORA verification code is: ${otp}

Use this code to ${content.message}.

This code is valid for ${expiry} minutes.

Do not share this code with anyone.

If you did not request this code, ignore this email.

Warm regards,
Team VELORA
  `;

  const html = `
<!DOCTYPE html>
<html>
<body style="margin:0;padding:24px;background:#f5f1ec;
font-family:Arial,sans-serif;color:#191919;">

<div style="max-width:560px;margin:auto;background:#ffffff;
border:1px solid #e5dfd8;">

  <div style="background:#191919;padding:30px;text-align:center;">
    <h1 style="color:#ffffff;letter-spacing:8px;margin:0;">
      VELORA
    </h1>

    <p style="color:#d4c2aa;font-size:10px;letter-spacing:2px;">
      TIMELESS STYLE. MODERN FEMININITY.
    </p>
  </div>

  <div style="padding:32px;">

    <p style="text-align:center;font-size:11px;
    letter-spacing:2px;color:#8a7968;">
      ACCOUNT SECURITY
    </p>

    <h2 style="text-align:center;font-family:Georgia,serif;">
      ${content.heading}
    </h2>

    <p>${purpose === "admin-activation" ? "Hello Administrator," : "Hello Customer,"}</p>

    <p style="line-height:1.7;color:#555555;">
      Use the verification code below to ${content.message}.
    </p>

    <div style="background:#f5f1ec;padding:24px;
    margin:24px 0;text-align:center;">

      <div style="font-size:34px;font-weight:bold;
      letter-spacing:10px;">
        ${otp}
      </div>

      <p style="font-size:13px;color:#777777;">
        Valid for ${expiry} minutes
      </p>

    </div>

    <p style="font-size:13px;color:#666666;line-height:1.7;">
      For your security, do not share this code with anyone.
      VELORA will never ask you to disclose your OTP.
    </p>

    <p style="font-size:13px;color:#666666;line-height:1.7;">
      If you did not request this code, you can safely
      ignore this email.
    </p>

    <p>
      Warm regards,<br>
      <strong>Team VELORA</strong>
    </p>

  </div>

  <div style="background:#191919;padding:20px;text-align:center;">

    <p style="font-size:12px;color:#ffffff;">
      &copy; ${new Date().getFullYear()} VELORA.
      All rights reserved.
    </p>

    <p style="font-size:11px;color:#bbbbbb;">
      This is an automated email. Please do not reply.
    </p>

  </div>

</div>

</body>
</html>
  `;

  return sendEmail({
    to: email,
    subject: content.subject,
    text,
    html
  });
};

module.exports = { sendOTPEmail };