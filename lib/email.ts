import nodemailer from "nodemailer";

type VerificationEmailInput = {
  to: string;
  verificationUrl: string;
};

function getAppUrl() {
  return process.env.APP_URL ?? "http://localhost:3000";
}

export function buildVerificationUrl(token: string) {
  return `${getAppUrl()}/verify-email?token=${encodeURIComponent(token)}`;
}

export async function sendVerificationEmail({ to, verificationUrl }: VerificationEmailInput) {
  const host = process.env.SMTP_HOST;
  const from = process.env.SMTP_FROM;

  if (!host || !from) {
    console.log(`Email verification link for ${to}: ${verificationUrl}`);
    return;
  }

  const port = Number(process.env.SMTP_PORT ?? 587);
  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: process.env.SMTP_SECURE === "true" || port === 465,
    auth:
      process.env.SMTP_USER && process.env.SMTP_PASSWORD
        ? {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASSWORD
          }
        : undefined
  });

  await transporter.sendMail({
    from,
    to,
    subject: "Verify your Art Portfolio account",
    text: `Verify your email address by opening this link: ${verificationUrl}`,
    html: `<p>Verify your email address by opening this link:</p><p><a href="${verificationUrl}">${verificationUrl}</a></p>`
  });
}
