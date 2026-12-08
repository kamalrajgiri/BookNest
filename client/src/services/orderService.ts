import { apiRequest } from './api';
import type {
  PaymentProvider,
  PaymentInitiateResponse,
  PaymentVerificationResponse,
} from '../types/order';

export async function initiatePayment(
  orderId: number,
  provider: PaymentProvider
): Promise<PaymentInitiateResponse> {
  return apiRequest<PaymentInitiateResponse>(
    `/orders/${orderId}/pay`,
    {
      method: 'POST',
      body: { provider },
    }
  );
}

export async function verifyKhaltiPayment(
  orderId: number
): Promise<PaymentVerificationResponse> {
  return apiRequest<PaymentVerificationResponse>(
    `/orders/${orderId}/verify-payment`,
    { method: 'POST' }
  );
}

export async function verifyStripePayment(
  orderId: number,
  sessionId: string
): Promise<PaymentVerificationResponse> {
  return apiRequest<PaymentVerificationResponse>(
    `/orders/${orderId}/verify-stripe-payment`,
    {
      method: 'POST',
      body: { sessionId },
    }
  );
}