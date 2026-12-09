import Notification, {
  type NotificationType,
} from '../models/Notification.js';
import { publishNotification } from './notificationStream.js';

// Creates an in-app notification. It never throws, so a notification problem
// can never break an order or a payment.
export async function notifyUser(
  userId: number,
  message: string,
  type: NotificationType = 'general'
): Promise<void> {
  try {
    await Notification.create({
      userId,
      message: message.slice(0, 255),
      type,
    });
    publishNotification(userId);
  } catch (error) {
    console.error('[notifications]: Could not create notification:', error);
  }
}
