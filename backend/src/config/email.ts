import { Resend } from "resend";

function requiredEnv(name: string): string {
  const value = process.env[name];

  if (!value) {
    throw new Error(`${name} is not configured.`);
  }

  return value;
}

interface EmailOptions {
  to: string;
  subject: string;
  html: string;
  idempotencyKey?: string;
}

export async function sendEmail({
  to,
  subject,
  html,
  idempotencyKey,
}: EmailOptions) {
  const apiKey = requiredEnv("RESEND_API_KEY");
  const sender = requiredEnv("RESEND_FROM");

  const resend = new Resend(apiKey);

  const { data, error } = await resend.emails.send(
    {
      from: sender,
      to,
      subject,
      html,
    },
    { idempotencyKey },
  );

  if (error) {
    throw new Error(`Email delivery failed: ${error.message}`);
  }

  return data;
}
