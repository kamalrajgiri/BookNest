import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock3,
  CreditCard,
  ShieldCheck,
} from 'lucide-react';

import {
  verifyKhaltiPayment,
  verifyStripePayment,
} from '../services/orderService';

import type {
  PaymentProvider,
  PaymentVerificationResponse,
} from '../types/order';

const verificationRequests = new Map<
  string,
  Promise<PaymentVerificationResponse>
>();

function verifyOrderPayment(
  provider: PaymentProvider,
  orderId: number,
  sessionId?: string
): Promise<PaymentVerificationResponse> {
  const requestKey = `${provider}-${orderId}-${sessionId ?? ''}`;

  const existingRequest = verificationRequests.get(requestKey);

  if (existingRequest) {
    return existingRequest;
  }

  const request =
    provider === 'stripe'
      ? verifyStripePayment(orderId, sessionId!)
      : verifyKhaltiPayment(orderId);

  verificationRequests.set(requestKey, request);

  const clearRequest = () => {
    if (verificationRequests.get(requestKey) === request) {
      verificationRequests.delete(requestKey);
    }
  };

  void request.then(clearRequest, clearRequest);

  return request;
}

function PaymentReturn() {
  const [searchParams] = useSearchParams();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<
    PaymentVerificationResponse['data'] | null
  >(null);

  const provider: PaymentProvider =
    searchParams.get('provider') === 'stripe' ? 'stripe' : 'khalti';

  const providerName =
    provider === 'stripe' ? 'Stripe' : 'Khalti';

  useEffect(() => {
    let isActive = true;

    async function verifyPayment() {
      const rawOrderId =
        provider === 'stripe'
          ? searchParams.get('order_id')
          : searchParams.get('purchase_order_id');

      const sessionId =
        provider === 'stripe'
          ? searchParams.get('session_id')
          : null;

      const orderId = Number(rawOrderId);

      if (
        !rawOrderId ||
        !/^[1-9]\d*$/.test(rawOrderId) ||
        !Number.isSafeInteger(orderId)
      ) {
        setError('Invalid or missing order ID in payment return URL.');
        setLoading(false);
        return;
      }

      if (provider === 'stripe' && !sessionId) {
        setError('Missing Stripe Checkout session ID.');
        setLoading(false);
        return;
      }

      try {
        const response = await verifyOrderPayment(
          provider,
          orderId,
          sessionId ?? undefined
        );

        if (isActive) {
          setResult(response.data);
        }
      } catch (err) {
        if (isActive) {
          setError(
            err instanceof Error
              ? err.message
              : 'Unable to verify your payment.'
          );
        }
      } finally {
        if (isActive) {
          setLoading(false);
        }
      }
    }

    void verifyPayment();

    return () => {
      isActive = false;
    };
  }, [searchParams, provider]);

  if (loading) {
    return (
      <main className="shopping-page">
        <div className="payment-result">
          <div className="payment-result__icon payment-result__icon--pending">
            <div className="shopping-state__spinner" />
          </div>

          <span className="shopping-eyebrow">
            PAYMENT CONFIRMATION
          </span>

          <h1>Verifying your payment</h1>

          <p>
            Please wait while we confirm your transaction with{' '}
            {providerName}. Do not close this page.
          </p>

          <span className="payment-result__provider">
            <CreditCard size={16} />
            Secure payment verification
          </span>
        </div>
      </main>
    );
  }

  if (error || !result) {
    return (
      <main className="shopping-page">
        <div className="payment-result">
          <div className="payment-result__icon payment-result__icon--failed">
            <AlertCircle size={38} />
          </div>

          <span className="shopping-eyebrow">
            PAYMENT CONFIRMATION
          </span>

          <h1>Verification could not be completed</h1>

          <p role="alert">
            {error ?? 'Unable to verify your payment.'}
          </p>

          <p className="payment-result__disclaimer">
            If money was deducted, please contact support with your order
            details before attempting another payment.
          </p>

          <Link
            to="/orders"
            className="shopping-button shopping-button--primary"
          >
            Go to My Orders <ArrowRight size={17} />
          </Link>
        </div>
      </main>
    );
  }

  const isCompleted = result.paymentStatus === 'completed';
  const isFailed = result.paymentStatus === 'failed';
  const isPending = result.paymentStatus === 'pending';

  return (
    <main className="shopping-page">
      <div className="payment-result">
        <div
          className={`payment-result__icon ${isCompleted
              ? 'payment-result__icon--success'
              : isFailed
                ? 'payment-result__icon--failed'
                : 'payment-result__icon--pending'
            }`}
        >
          {isCompleted && <CheckCircle2 size={40} />}
          {isFailed && <AlertCircle size={40} />}
          {isPending && <Clock3 size={40} />}
        </div>

        <span className="shopping-eyebrow">
          PAYMENT CONFIRMATION
        </span>

        {isCompleted && (
          <>
            <h1>Payment successful!</h1>
            <p>
              Your payment has been verified by {providerName}. Thank you
              for shopping with BookNest.
            </p>
          </>
        )}

        {isFailed && (
          <>
            <h1>Payment was not completed</h1>
            <p>
              {providerName} did not confirm a successful payment. You
              can review your order and retry if it is still pending.
            </p>
          </>
        )}

        {isPending && (
          <>
            <h1>Payment is not yet confirmed</h1>
            <p>
              {providerName} has not confirmed this payment. Please check
              your order details for the latest payment status.
            </p>
          </>
        )}

        <div className="payment-result__details">
          <div>
            <span>Order number</span>
            <strong>#{result.orderId}</strong>
          </div>

          <div>
            <span>Payment provider</span>
            <strong>{providerName}</strong>
          </div>

          <div>
            <span>Payment status</span>
            <strong
              className={`payment-result__status payment-result__status--${result.paymentStatus}`}
            >
              {result.paymentStatus.replace(/_/g, ' ')}
            </strong>
          </div>

          {result.orderStatus && (
            <div>
              <span>Order status</span>
              <strong>
                {result.orderStatus.replace(/_/g, ' ')}
              </strong>
            </div>
          )}
        </div>

        {isCompleted && (
          <div className="payment-result__verified">
            <ShieldCheck size={17} />
            Transaction verified by the server
          </div>
        )}

        <div className="payment-result__actions">
          <Link
            to={`/orders/${result.orderId}`}
            className="shopping-button shopping-button--primary"
          >
            View Order Details <ArrowRight size={17} />
          </Link>

          <Link
            to="/orders"
            className="shopping-button shopping-button--secondary"
          >
            Back to My Orders
          </Link>
        </div>
      </div>
    </main>
  );
}

export default PaymentReturn;