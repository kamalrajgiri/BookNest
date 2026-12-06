import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  ClipboardList,
  Package,
} from 'lucide-react';

import { getOrders } from '../services/orderService';
import type { Order } from '../types/order';

function formatStatus(status: string) {
  return status.replace(/_/g, ' ');
}

function Orders() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isActive = true;

    async function loadOrders() {
      try {
        const response = await getOrders();

        if (isActive) {
          setOrders(response.data);
          setError(null);
        }
      } catch (err) {
        if (isActive) {
          setError(
            err instanceof Error
              ? err.message
              : 'Unable to load your orders.'
          );
        }
      } finally {
        if (isActive) {
          setLoading(false);
        }
      }
    }

    void loadOrders();

    return () => {
      isActive = false;
    };
  }, []);

  if (loading) {
    return (
      <main className="shopping-page">
        <div className="shopping-state">
          <div className="shopping-state__spinner" />
          <p>Loading your orders...</p>
        </div>
      </main>
    );
  }

  if (error) {
    return (
      <main className="shopping-page">
        <div className="shopping-container">
          <div className="shopping-heading">
            <div>
              <span className="shopping-eyebrow">YOUR PURCHASES</span>
              <h1>My Orders</h1>
            </div>
          </div>
          <p className="shopping-alert" role="alert">{error}</p>
          <Link to="/books" className="shopping-button shopping-button--secondary">
            <BookOpen size={17} />
            Browse books
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="shopping-page">
      <div className="shopping-container">
        <div className="shopping-heading">
          <div>
            <span className="shopping-eyebrow">YOUR PURCHASE HISTORY</span>
            <h1>My Orders</h1>
            <p>
              Keep track of your purchases and payment progress.
            </p>
          </div>

          <Link to="/books" className="shopping-back-link">
            <BookOpen size={17} />
            Continue shopping
          </Link>
        </div>

        {orders.length === 0 ? (
          <section className="shopping-empty">
            <div className="shopping-empty__icon">
              <ClipboardList size={34} />
            </div>
            <h2>Your reading journey starts here</h2>
            <p>
              You haven't placed any orders yet. Find your next favourite
              book in our collection.
            </p>
            <Link
              to="/books"
              className="shopping-button shopping-button--primary"
            >
              Browse books <ArrowRight size={17} />
            </Link>
          </section>
        ) : (
          <section className="orders-list" aria-label="Your orders">
            <div className="orders-list__heading">
              <h2>Order History</h2>
              <span>
                {orders.length} {orders.length === 1 ? 'order' : 'orders'}
              </span>
            </div>

            {orders.map((order) => (
              <article className="order-card" key={order.id}>
                <div className="order-card__header">
                  <div className="order-card__identity">
                    <div className="order-card__icon">
                      <Package size={19} />
                    </div>
                    <div>
                      <h3>Order #{order.id}</h3>
                      <p>
                        {new Date(order.createdAt).toLocaleString()}
                      </p>
                    </div>
                  </div>

                  <Link
                    to={`/orders/${order.id}`}
                    className="order-card__view"
                  >
                    View details <ArrowRight size={16} />
                  </Link>
                </div>

                <div className="order-card__statuses">
                  <div>
                    <span className="order-card__label">Order status</span>
                    <span
                      className={`order-status order-status--${order.status.toLowerCase()}`}
                    >
                      {formatStatus(order.status)}
                    </span>
                  </div>

                  <div>
                    <span className="order-card__label">Payment status</span>
                    <span
                      className={`order-status order-status--${order.Payment.status.toLowerCase()}`}
                    >
                      {formatStatus(order.Payment.status)}
                    </span>
                  </div>
                </div>

                <div className="order-card__items">
                  <h4>
                    Items ({order.OrderItems.length})
                  </h4>

                  {order.OrderItems.map((item) => (
                    <div className="order-card__item" key={item.id}>
                      <div>
                        <span className="order-card__book-title">
                          {item.bookTitle}
                        </span>
                        <span className="order-card__book-meta">
                          Quantity: {item.quantity} × Rs.{' '}
                          {Number(item.unitPrice).toFixed(2)}
                        </span>
                      </div>

                      <strong>
                        Rs.{' '}
                        {(
                          Number(item.unitPrice) * item.quantity
                        ).toFixed(2)}
                      </strong>
                    </div>
                  ))}
                </div>

                <div className="order-card__footer">
                  <span>Order total</span>
                  <strong>
                    Rs. {Number(order.totalAmount).toFixed(2)}
                  </strong>
                </div>
              </article>
            ))}
          </section>
        )}
      </div>
    </main>
  );
}

export default Orders;
