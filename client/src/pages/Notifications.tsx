import { Link } from 'react-router-dom';
import { Bell, CheckCheck, CreditCard, Package } from 'lucide-react';

import {
  useGetNotificationsQuery,
  useMarkAllNotificationsReadMutation,
  useMarkNotificationReadMutation,
} from '../services/notificationApi';
import type { AppNotification } from '../types/notification';

import './Notifications.css';

function formatTime(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return '';
  }

  return date.toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function NotificationIcon({ type }: { type: AppNotification['type'] }) {
  if (type === 'payment_update') return <CreditCard size={18} />;
  if (type === 'order_update') return <Package size={18} />;
  return <Bell size={18} />;
}

function Notifications() {
  const { data, isLoading, error } = useGetNotificationsQuery(undefined, {
    refetchOnMountOrArgChange: true,
    pollingInterval: 30000,
  });

  const [markRead] = useMarkNotificationReadMutation();
  const [markAllRead, { isLoading: markingAll }] =
    useMarkAllNotificationsReadMutation();

  const notifications = data?.data ?? [];
  const unreadCount = data?.unreadCount ?? 0;

  if (isLoading) {
    return (
      <main className="shopping-page">
        <div className="shopping-state">
          <div className="shopping-state__spinner" />
          <p>Loading your notifications...</p>
        </div>
      </main>
    );
  }

  return (
    <main className="shopping-page">
      <div className="shopping-container">
        <div className="shopping-heading">
          <div>
            <span className="shopping-eyebrow">STAY UPDATED</span>
            <h1>My Notifications</h1>
            <p>Updates about your orders and payments.</p>
          </div>
        </div>

        {error ? (
          <p className="shopping-alert" role="alert">
            Unable to load your notifications.
          </p>
        ) : notifications.length === 0 ? (
          <section className="shopping-empty">
            <div className="shopping-empty__icon">
              <Bell size={34} />
            </div>
            <h2>No notifications yet</h2>
            <p>
              When your orders are placed, paid or shipped, you will see
              updates here.
            </p>
            <Link
              to="/books"
              className="shopping-button shopping-button--primary"
            >
              Browse books
            </Link>
          </section>
        ) : (
          <>
            <div className="notifications-toolbar">
              <span>
                {unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}
              </span>

              {unreadCount > 0 && (
                <button
                  type="button"
                  className="shopping-button shopping-button--secondary"
                  disabled={markingAll}
                  onClick={() => void markAllRead()}
                >
                  <CheckCheck size={17} />
                  Mark all as read
                </button>
              )}
            </div>

            <section
              className="notifications-list"
              aria-label="Your notifications"
            >
              {notifications.map((notification) => (
                <button
                  type="button"
                  key={notification.id}
                  className={`notification-item${
                    notification.isRead ? '' : ' notification-item--unread'
                  }`}
                  onClick={() => {
                    if (!notification.isRead) {
                      void markRead(notification.id);
                    }
                  }}
                >
                  <span className="notification-item__icon">
                    <NotificationIcon type={notification.type} />
                  </span>

                  <span className="notification-item__body">
                    <p className="notification-item__message">
                      {notification.message}
                    </p>
                    <span className="notification-item__time">
                      {formatTime(notification.createdAt)}
                    </span>
                  </span>

                  {!notification.isRead && (
                    <span
                      className="notification-item__dot"
                      aria-label="Unread"
                    />
                  )}
                </button>
              ))}
            </section>
          </>
        )}
      </div>
    </main>
  );
}

export default Notifications;
