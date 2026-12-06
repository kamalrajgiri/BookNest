import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock3,
  CreditCard,
  Package,
  ShieldCheck,
} from 'lucide-react';

import {
  getOrderById,
  initiatePayment,
} from '../services/orderService';

import type { Order, PaymentProvider } from '../types/order';
import { useAppSelector } from '../store/hooks';

function formatStatus(status: string) {
  return status.replace(/_/g, ' ');
}

function OrderConfirmation() {
  const { id } = useParams<{ id: string }>();

  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [paymentInitiating, setPaymentInitiating] = useState(false);

  const { user } = useAppSelector((state) => state.auth);

  useEffect(() => {
    let isActive = true;

    async function loadOrder() {
      const orderId = Number(id);

      if (!id || !Number.isSafeInteger(orderId) || orderId <= 0) {
        setError('Invalid order ID.');
        setLoading(false);
        return;
      }

      try {
        const response = await getOrderById(orderId);

        if (isActive) {
          setOrder(response.data);
          setError(null);
        }
      } catch (err) {
        if (isActive) {
          setError(
            err instanceof Error
              ? err.message
              : 'Unable to load this order.'
          );
        }
      } finally {
        if (isActive) {
          setLoading(false);
        }
      }
    }

    void loadOrder();

    return () => {
      isActive = false;
    };
  }, [id]);

  async function handlePayment(provider: PaymentProvider) {
    if (!order || paymentInitiating) return;

    setPaymentInitiating(true);
    setPaymentError(null);

    try {
      const response = await initiatePayment(order.id, provider);

      if (response.data.paymentStatus === 'completed') {
        const updatedOrder = await getOrderById(order.id);
        setOrder(updatedOrder.data);
        setPaymentInitiating(false);
        return;
      }

      if (!response.data.paymentUrl) {
        throw new Error('Payment URL was not returned by the server.');
      }

      window.location.assign(response.data.paymentUrl);
    } catch (err) {
      setPaymentError(
        err instanceof Error
          ? err.message
          : 'Unable to initiate payment.'
      );
      setPaymentInitiating(false);
    }
  }

  if (loading) {
    return (
      <main className="shopping-page">
        <div className="shopping-state">
          <div className="shopping-state__spinner" />
          <p>Loading order details...</p>
        </div>
      </main>
    );
  }

  if (error || !order) {
    return (
      <main className="shopping-page">
        <div className="shopping-container">
          <div className="shopping-state">
            <Package size={38} />
            <h1>Unable to load order</h1>
            <p role="alert">{error ?? 'Order not found.'}</p>
            <Link
              to="/orders"
              className="shopping-button shopping-button--primary"
            >
              <ArrowLeft size={17} />
              Back to My Orders
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const paymentStatus = order.Payment.status;
  const providerSelected = order.Payment.providerSelected;
  const selectedProvider = order.Payment.provider;

  const canPay =
    user?.role === 'customer' &&
    order.status === 'pending' &&
    paymentStatus !== 'completed';

  const providerName =
    selectedProvider === 'khalti' ? 'Khalti' : 'Stripe';

  const paymentButtonLabel =
    paymentStatus === 'failed'
      ? `Retry ${providerName} Payment`
      : order.Payment.pidx || order.Payment.stripeSessionId
        ? `Resume ${providerName} Payment`
        : `Pay with ${providerName}`;

  const isPaymentCompleted = paymentStatus === 'completed';

  return (
    <main className="shopping-page">
      <div className="shopping-container order-details-container">
        <Link to="/orders" className="order-details__back">
          <ArrowLeft size={17} />
          Back to My Orders
        </Link>

        <div className="order-details__heading">
          <div>
            <span className="shopping-eyebrow">PURCHASE DETAILS</span>
            <h1>Order #{order.id}</h1>
            <p>
              Placed on {new Date(order.createdAt).toLocaleString()}
            </p>
          </div>

          <span
            className={`order-status order-status--${order.status.toLowerCase()}`}
          >
            {formatStatus(order.status)}
          </span>
        </div>

        {isPaymentCompleted && (
          <div className="order-success-banner" role="status">
            <CheckCircle2 size={22} />
            <div>
              <strong>Payment completed successfully</strong>
              <p>Your payment has been confirmed.</p>
            </div>
          </div>
        )}

        <div className="order-details-layout">
          <section className="order-details__main">
            <div className="order-panel">
              <div className="order-panel__heading">
                <div>
                  <Package size={19} />
                  <h2>Items in this order</h2>
                </div>
                <span>{order.OrderItems.length} items</span>
              </div>

              {order.OrderItems.map((item) => (
                <article className="order-detail-item" key={item.id}>
                  <div className="order-detail-item__icon">
                    <BookOpen size={23} />
                  </div>

                  <div className="order-detail-item__info">
                    <h3>{item.bookTitle}</h3>
                    <p>
                      Quantity: {item.quantity} × Rs.{' '}
                      {Number(item.unitPrice).toFixed(2)}
                    </p>
                  </div>

                  <strong className="order-detail-item__subtotal">
                    Rs.{' '}
                    {(
                      Number(item.unitPrice) * item.quantity
                    ).toFixed(2)}
                  </strong>
                </article>
              ))}
            </div>
          </section>

          <aside className="order-details__sidebar">
            <section className="order-panel order-payment-panel">
              <div className="order-panel__heading">
                <div>
                  <CreditCard size={19} />
                  <h2>Payment Summary</h2>
                </div>
              </div>

              <div className="order-payment-panel__status">
                <span>Payment status</span>
                <span
                  className={`order-status order-status--${paymentStatus.toLowerCase()}`}
                >
                  {formatStatus(paymentStatus)}
                </span>
              </div>

              <div className="order-payment-panel__row">
                <span>Provider</span>
                <strong>
                  {providerSelected ? providerName : 'Not selected'}
                </strong>
              </div>

              <div className="order-payment-panel__divider" />

              <div className="order-payment-panel__total">
                <span>Order total</span>
                <strong>
                  Rs. {Number(order.totalAmount).toFixed(2)}
                </strong>
              </div>

              {paymentStatus === 'pending' &&
                order.status === 'pending' && (
                  <div className="order-payment-message">
                    <Clock3 size={17} />
                    <p>Your payment is awaiting completion.</p>
                  </div>
                )}

              {providerSelected && paymentStatus !== 'completed' && (
                <p className="order-payment-panel__note">
                  {selectedProvider === 'khalti'
                    ? 'Khalti is selected for this order. You can resume or retry your Khalti payment.'
                    : 'Stripe is selected for this order. You can resume or retry your Stripe payment.'}
                </p>
              )}

              {paymentStatus === 'failed' && (
                <p className="order-payment-panel__note order-payment-panel__note--error">
                  Payment failed or was cancelled. You can retry if the
                  order is still pending.
                </p>
              )}

              {canPay && (
                <>
                  {providerSelected ? (
                    <button
                      type="button"
                      className="shopping-button shopping-button--primary order-payment-panel__button"
                      onClick={() => void handlePayment(selectedProvider)}
                      disabled={paymentInitiating}
                    >
                      {paymentInitiating
                        ? 'Redirecting...'
                        : paymentButtonLabel}
                      {!paymentInitiating && <ArrowRight size={17} />}
                    </button>
                  ) : (
                    <div className="order-payment-options">
                      <button
                        type="button"
                        className="shopping-button shopping-button--primary order-payment-panel__button"
                        onClick={() => void handlePayment('khalti')}
                        disabled={paymentInitiating}
                      >
                        {paymentInitiating
                          ? 'Redirecting...'
                          : 'Pay with Khalti'}
                        {!paymentInitiating && <ArrowRight size={17} />}
                      </button>

                      <button
                        type="button"
                        className="shopping-button shopping-button--secondary order-payment-panel__button"
                        onClick={() => void handlePayment('stripe')}
                        disabled={paymentInitiating}
                      >
                        {paymentInitiating
                          ? 'Redirecting...'
                          : 'Pay with Stripe'}
                        {!paymentInitiating && <ArrowRight size={17} />}
                      </button>
                    </div>
                  )}
                </>
              )}

              {paymentError && (
                <p className="shopping-alert" role="alert">
                  {paymentError}
                </p>
              )}

              {isPaymentCompleted && (
                <div className="order-payment-complete">
                  <ShieldCheck size={18} />
                  Payment verified
                </div>
              )}
            </section>
          </aside>
        </div>

        <div className="order-details__footer">
          <Link
            to="/books"
            className="shopping-button shopping-button--secondary"
          >
            <BookOpen size={17} />
            Continue browsing
          </Link>
        </div>
      </div>
    </main>
  );
}

export default OrderConfirmation;
