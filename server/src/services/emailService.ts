import { Resend } from 'resend';
import { config } from '../config/env.js';

const resend = new Resend(config.resend.apiKey);

export async function sendVerificationEmail(
  email: string,
  code: string
): Promise<void> {
  const { error } = await resend.emails.send({
    from: `BookNest <${config.resend.from}>`,
    to: email,
    subject: 'Verify your BookNest account',
    text: `Your BookNest verification code is ${code}. It expires in 10 minutes.`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 500px; margin: auto;">
        <h2>Welcome to BookNest!</h2>
        <p>Use the verification code below to activate your account.</p>
        <h1 style="letter-spacing: 8px;">${code}</h1>
        <p>This code expires in 10 minutes.</p>
        <p>If you did not create a BookNest account, you can ignore this email.</p>
      </div>
    `,
  });

  if (error) {
    throw new Error(`Resend error: ${error.message}`);
  }
}