
import type { Response } from 'express';

const notificationClients = new Map<number, Set<Response>>();

export function addNotificationClient(
  userId: number,
  res: Response
): () => void {
  let clients = notificationClients.get(userId);

  if (!clients) {
    clients = new Set<Response>();
    notificationClients.set(userId, clients);
  }

  clients.add(res);

  return () => {
    clients?.delete(res);

    if (clients?.size === 0) {
      notificationClients.delete(userId);
    }
  };
}

export function publishNotification(userId: number): void {
  const clients = notificationClients.get(userId);

  if (!clients) return;

  const event = `event: notification\ndata: {"type":"new_notification"}\n\n`;

  for (const client of clients) {
    if (!client.destroyed && client.writable) {
      client.write(event);
    }
  }
}
