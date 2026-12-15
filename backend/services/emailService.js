const nodemailer = require("nodemailer");

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || "smtp.gmail.com",
  port: Number(process.env.SMTP_PORT || 465),
  secure: process.env.SMTP_SECURE === "true",

  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS
  }
});

// Verify SMTP connection
async function verifyEmailConnection() {
  await transporter.verify();

  console.log(
    "VELORA Email Service Connected Successfully!"
  );
}

// Send email with optional attachments
async function sendEmail({
  to,
  subject,
  text,
  html,
  attachments = []
}) {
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