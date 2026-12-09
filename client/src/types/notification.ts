export type NotificationType =
  | 'order_update'
  | 'payment_update'
  | 'general';

export interface AppNotification {
  id: number;
  userId: number;
  message: string;
  type: NotificationType;
  isRead: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationsResponse {
  message: string;
  data: AppNotification[];
  unreadCount: number;
  pagination: {
    page: number;
    limit: number;
    totalNotifications: number;
    totalPages: number;
  };
}
