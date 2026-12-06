import { Op } from 'sequelize';
import EmailVerification from '../models/EmailVerification.js';

export async function deleteExpiredEmailVerifications(): Promise<void> {
  const deletedCount = await EmailVerification.destroy({
    where: {
      expiresAt: {
        [Op.lte]: new Date(),
      },
    },
  });

  if (deletedCount > 0) {
    console.log(`[email-verification]: Deleted ${deletedCount} expired OTP record(s).`);
  }
}

export function startEmailVerificationCleanup(): void {
  const cleanup = async () => {
    try {
      await deleteExpiredEmailVerifications();
    } catch (error) {
      console.error('[email-verification]: OTP cleanup failed:', error);
    }
  };

  // Clean expired records immediately when the server starts.
  void cleanup();

  // Repeat cleanup every minute.
  const cleanupInterval = setInterval(() => {
    void cleanup();
  }, 60_000);

  cleanupInterval.unref();
}