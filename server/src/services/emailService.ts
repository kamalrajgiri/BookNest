import nodemailer from 'nodemailer';
import { config } from '../config/env.js';

const transporter = nodemailer.createTransport({
  host: config.smtp.host,
  port: config.smtp.port,
  secure: config.smtp.secure,
  auth: {
    user: config.smtp.user,
    pass: config.smtp.pass,
  },
});

export async function sendVerificationEmail(
  email: string,
  code: string
): Promise<void> {
  await transporter.sendMail({
    from: {
      name: 'BookNest',
      address: config.smtp.from,
    },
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
}