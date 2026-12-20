
import { Resend } from "resend";

function requiredEnv(name: string): string {
  const value = process.env[name];

  if (!value) {
    throw new Error(`${name} is not configured.`);
  }

  return value;
}

const apiKey: string = requiredEnv("RESEND_API_KEY");
const sender: string = requiredEnv("RESEND_FROM");

const resend = new Resend(apiKey);

interface EmailOptions {
  to: string;
  subject: string;
  html: string;
}

export async function sendEmail({
  to,
  subject,
  html,
}: EmailOptions) {
  const { data, error } = await resend.emails.send({
    from: sender,
    to,
    subject,
    html,
  });

  if (error) {
    throw new Error(`Email delivery failed: ${error.message}`);
  }

  return data;
}
