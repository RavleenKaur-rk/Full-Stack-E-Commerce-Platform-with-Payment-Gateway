const nodemailer = require("nodemailer");

const provider = process.env.EMAIL_PROVIDER || "smtp";

const transporter = provider === "smtp"
  ? nodemailer.createTransport({
      host: process.env.SMTP_HOST || "smtp.gmail.com",
      port: Number(process.env.SMTP_PORT || 465),
      secure: process.env.SMTP_SECURE === "true",
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
      }
    })
  : null;

async function verifyEmailConnection() {
  if (provider === "brevo") {
    if (!process.env.BREVO_API_KEY || !process.env.EMAIL_FROM) {
      throw new Error("Brevo configuration missing");
    }

    console.log("VELORA Brevo configuration available");
    return;
  }

  await transporter.verify();
  console.log("VELORA Email Service Connected Successfully!");
}

async function sendEmail({
  to,
  subject,
  text,
  html,
  attachments = []
}) {
  if (provider === "brevo") {
    await verifyEmailConnection();

    const payload = {
      sender: {
        name: process.env.BREVO_SENDER_NAME || "VELORA",
        email: process.env.EMAIL_FROM
      },
      to: [{ email: to }],
      subject
    };

    if (text) payload.textContent = text;
    if (html) payload.htmlContent = html;

    if (attachments.length > 0) {
      payload.attachment = attachments.map((file) => ({
        name: file.filename,
        content: Buffer.from(file.content).toString("base64")
      }));
    }

    const response = await fetch(
      "https://api.brevo.com/v3/smtp/email",
      {
        method: "POST",
        headers: {
          "accept": "application/json",
          "api-key": process.env.BREVO_API_KEY,
          "content-type": "application/json"
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(15000)
      }
    );

    const result = await response.json();

    if (!response.ok || !result.messageId) {
      throw new Error(
        `Brevo email request failed (HTTP ${response.status})`
      );
    }

    return {
      messageId: result.messageId,
      accepted: [to],
      rejected: []
    };
  }

  if (provider !== "smtp") {
    throw new Error("Unsupported email provider");
  }

  return transporter.sendMail({
    from: process.env.EMAIL_FROM || process.env.SMTP_USER,
    to,
    subject,
    text,
    html,
    attachments
  });
}

module.exports = {
  verifyEmailConnection,
  sendEmail
};
