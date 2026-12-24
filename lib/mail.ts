import "server-only";
import nodemailer from "nodemailer";

const dev = process.env.NODE_ENV !== "production";

// Taken from settings, never from the request, so nobody can make the site
// email out a reset link that points at their own server.
const appUrl = () => process.env.APP_URL || (dev ? "http://localhost:3000" : "");

export const canSendMail = () =>
  dev || Boolean(process.env.SMTP_URL && process.env.MAIL_FROM && appUrl());

export async function sendResetLink(to: string, token: string) {
  const link = new URL(`/reset?token=${token}`, appUrl()).href;
  if (!process.env.SMTP_URL && dev) {
    console.log(`Email is not set up. Password reset link for ${to}: ${link}`);
    return;
  }
  await nodemailer.createTransport(process.env.SMTP_URL).sendMail({
    from: process.env.MAIL_FROM,
    to,
    subject: "Reset your Shop log password",
    text: `Open this link to choose a new password:\n\n${link}\n\nIt works once and expires in 1 hour. If you didn't ask for this, ignore this email and your password stays the same.\n`,
  });
}
