
import { config } from '../config/env.js';

const BREVO_ENDPOINT = 'https://api.brevo.com/v3/smtp/email';

export async function sendVerificationEmail(
  email: string,
  code: string
): Promise<void> {
  const response = await fetch(BREVO_ENDPOINT, {
    method: 'POST',
    headers: {
      'api-key': config.brevo.apiKey,
      'content-type': 'application/json',
      accept: 'application/json',
    },
    body: JSON.stringify({
      sender: {
        name: config.brevo.senderName,
        email: config.brevo.senderEmail,
      },
      to: [{ email }],
      subject: 'Verify your BookNest account',
      textContent: `Your BookNest verification code is ${code}. It expires in 10 minutes.`,
      htmlContent: `
        <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; color: #333;">
          <h2 style="color: #2563eb;">Welcome to BookNest!</h2>
          <p>Thank you for creating your BookNest account.</p>
          <p>Your email verification code is:</p>
          <div style="font-size: 32px; font-weight: bold; letter-spacing: 8px; padding: 16px; background: #f3f4f6; text-align: center; border-radius: 8px;">
            ${code}
          </div>
          <p>This code expires in <strong>10 minutes</strong>.</p>
          <p>If you did not create this account, you can ignore this email.</p>
          <p>Thanks,<br />The BookNest Team</p>
        </div>
      `,
    }),
    signal: AbortSignal.timeout(15000),
  });

  if (!response.ok) {
    const details = await response.text().catch(() => '');
    throw new Error(`Brevo error ${response.status}: ${details}`);
  }
}
