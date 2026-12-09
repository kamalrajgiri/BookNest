import type { Request, Response } from 'express';
import Stripe from 'stripe';
import type { Transaction } from 'sequelize';

import { sequelize } from '../config/database.js';
import { config } from '../config/env.js';

import Order from '../models/Order.js';
import Payment, {
  type PaymentProvider,
} from '../models/Payment.js';
import PaymentAttempt from '../models/PaymentAttempt.js';
import User from '../models/User.js';
import { notifyUser } from '../services/notificationService.js';

// --------------------------------------------------
// Types
// --------------------------------------------------

interface KhaltiInitiateResponse {
  pidx: string;
  payment_url: string;
  expires_at: string;
  expires_in: number;
}

interface KhaltiLookupResponse {
  pidx: string;
  total_amount: number;
  status: string;
  transaction_id: string | null;
  fee: number;
  refunded: boolean;
}

type PaymentAttemptIdentifier =
  | {
    pidx: string;
    stripeSessionId?: never;
  }
  | {
    stripeSessionId: string;
    pidx?: never;
  };

type PaymentAttemptStatus =
  | 'pending'
  | 'completed'
  | 'failed';

// --------------------------------------------------
// Errors
// --------------------------------------------------

class HttpError extends Error {
  constructor(
    public statusCode: number,
    message: string
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

// --------------------------------------------------
// General helpers
// --------------------------------------------------

function parseId(value: unknown): number | null {
  if (
    typeof value !== 'string' ||
    !/^[1-9]\d*$/.test(value)
  ) {
    return null;
  }

  const parsed = Number(value);

  return Number.isSafeInteger(parsed) ? parsed : null;
}

function getUserId(req: Request): number {
  const userId = req.user?.userId;

  if (
    typeof userId !== 'number' ||
    !Number.isSafeInteger(userId) ||
    userId <= 0
  ) {
    throw new HttpError(
      401,
      'Authentication required.'
    );
  }

  return userId;
}

function parsePaymentProvider(
  value: unknown
): PaymentProvider {
  if (value !== 'khalti' && value !== 'stripe') {
    throw new HttpError(
      400,
      'Choose a valid payment provider.'
    );
  }

  return value;
}

function toPaisa(amount: string | number): number {
  const amountString = String(amount);

  if (!/^\d+(\.\d{1,2})?$/.test(amountString)) {
    throw new HttpError(
      400,
      'Invalid payment amount.'
    );
  }

  const [rupees, paisa = ''] = amountString.split('.');

  const result =
    Number(rupees) * 100 +
    Number(paisa.padEnd(2, '0'));

  if (!Number.isSafeInteger(result) || result <= 0) {
    throw new HttpError(
      400,
      'Invalid payment amount.'
    );
  }

  return result;
}

function getErrorResponse(error: unknown): {
  statusCode: number;
  message: string;
} {
  if (error instanceof HttpError) {
    return {
      statusCode: error.statusCode,
      message: error.message,
    };
  }

  console.error('Payment controller error:', error);

  return {
    statusCode: 500,
    message: 'An unexpected error occurred.',
  };
}

// --------------------------------------------------
// Payment attempt helpers
// --------------------------------------------------

async function savePaymentAttempt(
  details: {
    paymentId: number;
    provider: PaymentProvider;
    paymentUrl: string;
    expiresAt: Date | null;
  } & PaymentAttemptIdentifier,
  transaction: Transaction
): Promise<void> {
  const where =
    'pidx' in details && details.pidx
      ? { pidx: details.pidx }
      : {
        stripeSessionId:
          details.stripeSessionId!,
      };

  const existingAttempt = await PaymentAttempt.findOne({
    where,
    transaction,
    lock: transaction.LOCK.UPDATE,
  });

  if (existingAttempt) {
    // Never downgrade an already completed attempt.
    if (existingAttempt.status === 'completed') {
      return;
    }

    existingAttempt.paymentId = details.paymentId;
    existingAttempt.provider = details.provider;
    existingAttempt.status = 'pending';
    existingAttempt.paymentUrl = details.paymentUrl;
    existingAttempt.expiresAt = details.expiresAt;

    await existingAttempt.save({ transaction });

    return;
  }

  await PaymentAttempt.create(
    {
      paymentId: details.paymentId,
      provider: details.provider,
      status: 'pending',
      pidx:
        'pidx' in details
          ? details.pidx
          : null,
      stripeSessionId:
        'stripeSessionId' in details
          ? details.stripeSessionId
          : null,
      transactionId: null,
      paymentUrl: details.paymentUrl,
      expiresAt: details.expiresAt,
    },
    { transaction }
  );
}

async function updatePaymentAttempt(
  identifier: PaymentAttemptIdentifier,
  status: PaymentAttemptStatus,
  transaction: Transaction,
  transactionId?: string | null
): Promise<void> {
  const where =
    'pidx' in identifier && identifier.pidx
      ? { pidx: identifier.pidx }
      : {
        stripeSessionId:
          identifier.stripeSessionId!,
      };

  const attempt = await PaymentAttempt.findOne({
    where,
    transaction,
    lock: transaction.LOCK.UPDATE,
  });

  if (!attempt) {
    return;
  }

  // A completed attempt must never become failed or pending.
  if (
    attempt.status === 'completed' &&
    status !== 'completed'
  ) {
    return;
  }

  attempt.status = status;

  if (transactionId) {
    attempt.transactionId = transactionId;
  }

  await attempt.save({ transaction });
}

// --------------------------------------------------
// Stripe helpers
// --------------------------------------------------

function getStripeClient(): Stripe {
  if (!config.stripeSecretKey) {
    throw new HttpError(
      500,
      'Stripe payment is not configured.'
    );
  }

  return new Stripe(config.stripeSecretKey);
}

function getStripeTransactionId(
  session: Stripe.Checkout.Session
): string {
  if (typeof session.payment_intent === 'string') {
    return session.payment_intent;
  }

  return session.payment_intent?.id ?? session.id;
}

function validateStripeSession(
  session: Stripe.Checkout.Session,
  expected: {
    orderId: number;
    userId: number;
    amount: number;
  }
): void {
  if (
    session.amount_total !== expected.amount ||
    session.currency !== 'npr' ||
    session.metadata?.orderId !==
    String(expected.orderId) ||
    session.metadata?.userId !==
    String(expected.userId) ||
    session.client_reference_id !==
    String(expected.orderId)
  ) {
    throw new HttpError(
      400,
      'Stripe payment details do not match this order.'
    );
  }
}

export async function expireStripeCheckoutSession(
  sessionId: string
): Promise<'expired' | 'completed' | 'already_expired'> {
  const stripe = getStripeClient();

  const session =
    await stripe.checkout.sessions.retrieve(sessionId);

  if (session.status === 'complete') {
    return 'completed';
  }

  if (session.status === 'expired') {
    return 'already_expired';
  }

  await stripe.checkout.sessions.expire(sessionId);

  const updatedSession =
    await stripe.checkout.sessions.retrieve(sessionId);

  if (updatedSession.status === 'complete') {
    return 'completed';
  }

  if (updatedSession.status !== 'expired') {
    throw new HttpError(
      409,
      'Stripe Checkout session could not be safely expired.'
    );
  }

  return 'expired';
}

// --------------------------------------------------
// Khalti helpers
// --------------------------------------------------


async function khaltiRequest<T>(
  endpoint: string,
  body: Record<string, unknown>,
  allowTerminalLookupResponse = false
): Promise<T> {
  if (!config.khaltiSecretKey) {
    throw new HttpError(
      500,
      'Khalti payment is not configured.'
    );
  }

  let response: globalThis.Response;

  try {
    response = await fetch(
      `${config.khaltiBaseUrl}/${endpoint}`,
      {
        method: 'POST',
        headers: {
          Authorization: `Key ${config.khaltiSecretKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(15000),
      }
    );
  } catch {
    throw new HttpError(
      502,
      'Unable to connect to Khalti. Please try again.'
    );
  }

  const responseData: unknown =
    await response.json().catch(() => null);

  const isObject =
    typeof responseData === 'object' &&
    responseData !== null;

  // Khalti sandbox can return HTTP 400 for an
  // expired lookup while providing valid payment details.
  const isValidTerminalLookup =
    allowTerminalLookupResponse &&
    response.status === 400 &&
    isObject &&
    'status' in responseData &&
    typeof responseData.status === 'string' &&
    isTerminalKhaltiStatus(responseData.status);

  if (!response.ok && !isValidTerminalLookup) {
    console.error(
      'Khalti API error:',
      response.status,
      responseData
    );

    throw new HttpError(
      502,
      'Khalti could not process the payment request.'
    );
  }

  if (!isObject) {
    throw new HttpError(
      502,
      'Invalid response received from Khalti.'
    );
  }

  return responseData as T;
}

async function lookupKhaltiPayment(
  pidx: string
): Promise<KhaltiLookupResponse> {
  return khaltiRequest<KhaltiLookupResponse>(
    'epayment/lookup/',
    { pidx },
    true
  );
}

function isTerminalKhaltiStatus(
  status: string
): boolean {
  return [
    'User canceled',
    'Expired',
    'Failed',
    'Canceled',
  ].includes(status);
}

function validateKhaltiLookup(
  lookup: KhaltiLookupResponse,
  expected: {
    pidx: string;
    amount: number;
  }
): void {
  if (
    lookup.pidx !== expected.pidx ||
    lookup.total_amount !== expected.amount
  ) {
    throw new HttpError(
      400,
      'Khalti payment details do not match this order.'
    );
  }
}

// --------------------------------------------------
// Khalti completion helper
// --------------------------------------------------

async function completeKhaltiPayment(
  details: {
    orderId: number;
    userId: number;
    pidx: string;
    transactionId: string;
  }
): Promise<void> {
  await sequelize.transaction(async (transaction) => {
    const order = await Order.findOne({
      where: {
        id: details.orderId,
        userId: details.userId,
      },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    const payment = await Payment.findOne({
      where: { orderId: details.orderId },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (!order || !payment) {
      throw new HttpError(
        404,
        'Order or payment record not found.'
      );
    }

    if (
      payment.provider !== 'khalti' ||
      !payment.providerSelected
    ) {
      throw new HttpError(
        409,
        'This order is not assigned to Khalti.'
      );
    }

    if (
      payment.status === 'completed' &&
      order.status === 'paid'
    ) {
      await updatePaymentAttempt(
        { pidx: details.pidx },
        'completed',
        transaction,
        details.transactionId
      );

      return;
    }

    if (
      order.status !== 'pending' ||
      payment.status !== 'pending' ||
      payment.pidx !== details.pidx
    ) {
      throw new HttpError(
        409,
        'Order or payment changed before verification completed.'
      );
    }

    payment.status = 'completed';
    payment.transactionId = details.transactionId;

    order.status = 'paid';

    await updatePaymentAttempt(
      { pidx: details.pidx },
      'completed',
      transaction,
      details.transactionId
    );

    await payment.save({ transaction });
    await order.save({ transaction });
    transaction.afterCommit(() => {
      void notifyUser(
        order.userId,
        `Payment received for Order #${order.id}. Thank you for shopping with BookNest!`,
        'payment_update'
      );
    });
  });
}

// --------------------------------------------------
// Stripe completion
// --------------------------------------------------

async function completeStripePayment(
  session: Stripe.Checkout.Session
): Promise<void> {
  if (session.payment_status !== 'paid') {
    throw new HttpError(
      400,
      'Stripe has not confirmed this payment.'
    );
  }

  const orderId = parseId(session.metadata?.orderId);
  const userId = parseId(session.metadata?.userId);

  if (!orderId || !userId) {
    throw new HttpError(
      400,
      'Invalid Stripe order metadata.'
    );
  }

  await sequelize.transaction(async (transaction) => {
    const order = await Order.findOne({
      where: { id: orderId, userId },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    const payment = await Payment.findOne({
      where: { orderId },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (!order || !payment) {
      throw new HttpError(
        404,
        'Order or payment record not found.'
      );
    }

    validateStripeSession(session, {
      orderId,
      userId,
      amount: toPaisa(payment.amount),
    });

    if (
      payment.provider !== 'stripe' ||
      !payment.providerSelected ||
      payment.stripeSessionId !== session.id
    ) {
      throw new HttpError(
        409,
        'Stripe session does not belong to this payment.'
      );
    }

    const transactionId =
      getStripeTransactionId(session);

    if (
      payment.status === 'completed' &&
      order.status !== 'pending'
    ) {
      await updatePaymentAttempt(
        { stripeSessionId: session.id },
        'completed',
        transaction,
        payment.transactionId ?? transactionId
      );

      return;
    }

    if (
      payment.status !== 'pending' ||
      order.status !== 'pending'
    ) {
      throw new HttpError(
        409,
        'Order or payment is no longer eligible for completion.'
      );
    }

    payment.status = 'completed';
    payment.transactionId = transactionId;

    order.status = 'paid';

    await updatePaymentAttempt(
      { stripeSessionId: session.id },
      'completed',
      transaction,
      transactionId
    );

    await payment.save({ transaction });
    await order.save({ transaction });
    transaction.afterCommit(() => {
      void notifyUser(
        order.userId,
        `Payment received for Order #${order.id}. Thank you for shopping with BookNest!`,
        'payment_update'
      );
    });
  });
}

// --------------------------------------------------
// Stripe failed session helper
// --------------------------------------------------

async function markStripeSessionFailed(
  session: Stripe.Checkout.Session
): Promise<void> {
  const orderId = parseId(session.metadata?.orderId);
  const userId = parseId(session.metadata?.userId);

  if (!orderId || !userId) {
    return;
  }

  await sequelize.transaction(async (transaction) => {
    const order = await Order.findOne({
      where: { id: orderId, userId },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    const payment = await Payment.findOne({
      where: { orderId },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (
      !order ||
      order.status !== 'pending' ||
      !payment ||
      payment.provider !== 'stripe' ||
      payment.status === 'completed' ||
      payment.stripeSessionId !== session.id
    ) {
      return;
    }

    await updatePaymentAttempt(
      { stripeSessionId: session.id },
      'failed',
      transaction
    );

    payment.status = 'failed';
    payment.stripeSessionId = null;
    payment.paymentUrl = null;
    payment.expiresAt = null;

    await payment.save({ transaction });
  });
}

// --------------------------------------------------
// Khalti payment initiation
// --------------------------------------------------

async function initiateKhaltiPaymentForOrder(
  req: Request,
  res: Response
): Promise<void> {
  const orderId = parseId(req.params.id);
  const userId = getUserId(req);

  if (!orderId) {
    throw new HttpError(400, 'Invalid order ID.');
  }

  const paymentDetails = await sequelize.transaction(
    async (transaction) => {
      const order = await Order.findOne({
        where: { id: orderId, userId },
        transaction,
        lock: transaction.LOCK.UPDATE,
      });

      if (!order) {
        throw new HttpError(404, 'Order not found.');
      }

      if (order.status !== 'pending') {
        throw new HttpError(
          400,
          'Only pending orders can be paid.'
        );
      }

      const payment = await Payment.findOne({
        where: { orderId },
        transaction,
        lock: transaction.LOCK.UPDATE,
      });

      if (!payment) {
        throw new HttpError(
          404,
          'Payment record not found.'
        );
      }

      if (
        payment.provider !== 'khalti' ||
        !payment.providerSelected
      ) {
        throw new HttpError(
          409,
          'This order is not assigned to Khalti.'
        );
      }

      if (payment.status === 'completed') {
        throw new HttpError(
          409,
          'This order has already been paid.'
        );
      }

      const user = await User.findByPk(userId, {
        transaction,
      });

      if (!user) {
        throw new HttpError(404, 'User not found.');
      }

      const amount = toPaisa(payment.amount);

      if (amount < 1000) {
        throw new HttpError(
          400,
          'Khalti payments must be at least NPR 10.'
        );
      }

      return {
        amount,
        customerName: user.name,
        customerEmail: user.email,
        pidx: payment.pidx,
        paymentUrl: payment.paymentUrl,
        expiresAt: payment.expiresAt,
      };
    }
  );

  // Inspect an existing Khalti session.
  // Capture the pidx so TypeScript retains its string type
  // inside nested asynchronous callbacks.
  const existingPidx = paymentDetails.pidx;

  if (existingPidx) {
    const lookupResponse =
      await lookupKhaltiPayment(existingPidx);

    validateKhaltiLookup(lookupResponse, {
      pidx: existingPidx,
      amount: paymentDetails.amount,
    });

    if (lookupResponse.status === 'Completed') {
      if (!lookupResponse.transaction_id) {
        throw new HttpError(
          502,
          'Khalti did not return a transaction ID.'
        );
      }

      await completeKhaltiPayment({
        orderId,
        userId,
        pidx: existingPidx,
        transactionId: lookupResponse.transaction_id,
      });

      res.status(200).json({
        message: 'Payment has already been completed.',
        data: {
          orderId,
          provider: 'khalti',
          paymentStatus: 'completed',
          orderStatus: 'paid',
          transactionId: lookupResponse.transaction_id,
          currency: 'NPR',
        },
      });

      return;
    }

    if (isTerminalKhaltiStatus(lookupResponse.status)) {
      await sequelize.transaction(async (transaction) => {
        const order = await Order.findOne({
          where: { id: orderId, userId },
          transaction,
          lock: transaction.LOCK.UPDATE,
        });

        const payment = await Payment.findOne({
          where: { orderId },
          transaction,
          lock: transaction.LOCK.UPDATE,
        });

        if (
          !order ||
          order.status !== 'pending' ||
          !payment ||
          payment.pidx !== existingPidx ||
          payment.provider !== 'khalti' ||
          payment.status === 'completed'
        ) {
          throw new HttpError(
            409,
            'Order or payment changed. Refresh and try again.'
          );
        }

        await updatePaymentAttempt(
          { pidx: existingPidx },
          'failed',
          transaction
        );

        payment.pidx = null;
        payment.paymentUrl = null;
        payment.expiresAt = null;
        payment.transactionId = null;
        payment.status = 'pending';

        await payment.save({ transaction });
      });
    } else {
      if (!paymentDetails.paymentUrl) {
        throw new HttpError(
          409,
          'An active Khalti session exists, but its payment URL is unavailable.'
        );
      }

      res.status(200).json({
        message: 'Resuming existing Khalti payment session.',
        data: {
          orderId,
          provider: 'khalti',
          pidx: existingPidx,
          paymentUrl: paymentDetails.paymentUrl,
          expiresAt: paymentDetails.expiresAt,
          expiresIn: paymentDetails.expiresAt
            ? Math.max(
              0,
              Math.floor(
                (paymentDetails.expiresAt.getTime() -
                  Date.now()) /
                1000
              )
            )
            : 0,
        },
      });

      return;
    }
  }

  // Create a new Khalti session.
  const khaltiResponse =
    await khaltiRequest<KhaltiInitiateResponse>(
      'epayment/initiate/',
      {
        return_url:
          `${config.clientUrl}/payment/return`,
        website_url: config.clientUrl,
        amount: paymentDetails.amount,
        purchase_order_id: String(orderId),
        purchase_order_name:
          `BookNest Order #${orderId}`,
        customer_info: {
          name: paymentDetails.customerName,
          email: paymentDetails.customerEmail,
        },
      }
    );

  const expiresAt = new Date(
    khaltiResponse.expires_at
  );

  if (
    !khaltiResponse.pidx ||
    !khaltiResponse.payment_url ||
    Number.isNaN(expiresAt.getTime())
  ) {
    throw new HttpError(
      502,
      'Khalti returned an invalid payment session.'
    );
  }

  await sequelize.transaction(async (transaction) => {
    const order = await Order.findOne({
      where: { id: orderId, userId },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    const payment = await Payment.findOne({
      where: { orderId },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (
      !order ||
      order.status !== 'pending' ||
      !payment ||
      payment.provider !== 'khalti' ||
      !payment.providerSelected ||
      payment.status === 'completed' ||
      payment.pidx
    ) {
      throw new HttpError(
        409,
        'Order or payment changed while initiating Khalti.'
      );
    }

    payment.pidx = khaltiResponse.pidx;
    payment.paymentUrl = khaltiResponse.payment_url;
    payment.expiresAt = expiresAt;
    payment.status = 'pending';

    await payment.save({ transaction });

    await savePaymentAttempt(
      {
        paymentId: payment.id,
        provider: 'khalti',
        pidx: khaltiResponse.pidx,
        paymentUrl: khaltiResponse.payment_url,
        expiresAt,
      },
      transaction
    );
  });

  res.status(200).json({
    message: 'Khalti payment initiated successfully.',
    data: {
      orderId,
      provider: 'khalti',
      pidx: khaltiResponse.pidx,
      paymentUrl: khaltiResponse.payment_url,
      expiresAt: khaltiResponse.expires_at,
      expiresIn: khaltiResponse.expires_in,
    },
  });
}

// --------------------------------------------------
// Stripe Checkout initiation
// --------------------------------------------------

async function initiateStripePaymentForOrder(
  req: Request,
  res: Response
): Promise<void> {
  const orderId = parseId(req.params.id);
  const userId = getUserId(req);

  if (!orderId) {
    throw new HttpError(400, 'Invalid order ID.');
  }

  const paymentDetails = await sequelize.transaction(
    async (transaction) => {
      const order = await Order.findOne({
        where: { id: orderId, userId },
        transaction,
        lock: transaction.LOCK.UPDATE,
      });

      if (!order) {
        throw new HttpError(404, 'Order not found.');
      }

      if (order.status !== 'pending') {
        throw new HttpError(
          400,
          'Only pending orders can be paid.'
        );
      }

      const payment = await Payment.findOne({
        where: { orderId },
        transaction,
        lock: transaction.LOCK.UPDATE,
      });

      if (!payment) {
        throw new HttpError(
          404,
          'Payment record not found.'
        );
      }

      if (
        payment.provider !== 'stripe' ||
        !payment.providerSelected
      ) {
        throw new HttpError(
          409,
          'This order is not assigned to Stripe.'
        );
      }

      if (payment.status === 'completed') {
        throw new HttpError(
          409,
          'This order has already been paid.'
        );
      }

      const user = await User.findByPk(userId, {
        transaction,
      });

      if (!user) {
        throw new HttpError(404, 'User not found.');
      }

      return {
        amount: toPaisa(payment.amount),
        sessionId: payment.stripeSessionId,
        customerEmail: user.email,
      };
    }
  );

  const stripe = getStripeClient();

  // Resume or resolve an existing session.
  if (paymentDetails.sessionId) {
    let existingSession: Stripe.Checkout.Session;

    try {
      existingSession =
        await stripe.checkout.sessions.retrieve(
          paymentDetails.sessionId
        );
    } catch (error) {
      console.error(
        'Stripe session retrieval failed:',
        error
      );

      throw new HttpError(
        502,
        'Unable to retrieve the existing Stripe session.'
      );
    }

    validateStripeSession(existingSession, {
      orderId,
      userId,
      amount: paymentDetails.amount,
    });

    if (existingSession.status === 'open') {
      if (!existingSession.url) {
        throw new HttpError(
          502,
          'Stripe payment URL is unavailable.'
        );
      }

      res.status(200).json({
        message: 'Resuming existing Stripe payment session.',
        data: {
          orderId,
          provider: 'stripe',
          sessionId: existingSession.id,
          paymentUrl: existingSession.url,
          expiresAt: existingSession.expires_at
            ? new Date(
              existingSession.expires_at * 1000
            )
            : null,
        },
      });

      return;
    }

    if (
      existingSession.status === 'complete' &&
      existingSession.payment_status === 'paid'
    ) {
      await completeStripePayment(existingSession);

      res.status(200).json({
        message: 'Payment has already been completed.',
        data: {
          orderId,
          provider: 'stripe',
          sessionId: existingSession.id,
          paymentStatus: 'completed',
          orderStatus: 'paid',
        },
      });

      return;
    }

    if (existingSession.status === 'complete') {
      throw new HttpError(
        409,
        'Stripe Checkout is complete, but payment is not confirmed.'
      );
    }

    // The session is expired. Release its ID but retain
    // the currently selected provider.
    await sequelize.transaction(async (transaction) => {
      const payment = await Payment.findOne({
        where: { orderId },
        transaction,
        lock: transaction.LOCK.UPDATE,
      });

      if (
        !payment ||
        payment.provider !== 'stripe' ||
        payment.stripeSessionId !== existingSession.id ||
        payment.status === 'completed'
      ) {
        throw new HttpError(
          409,
          'Payment changed. Refresh and try again.'
        );
      }

      await updatePaymentAttempt(
        { stripeSessionId: existingSession.id },
        'failed',
        transaction
      );

      payment.stripeSessionId = null;
      payment.paymentUrl = null;
      payment.expiresAt = null;
      payment.status = 'failed';

      await payment.save({ transaction });
    });
  }

  // Create a fresh Checkout session.
  let session: Stripe.Checkout.Session;

  try {
    session = await stripe.checkout.sessions.create({
      mode: 'payment',
      customer_email: paymentDetails.customerEmail,

      line_items: [
        {
          price_data: {
            currency: 'npr',
            unit_amount: paymentDetails.amount,
            product_data: {
              name: `BookNest Order #${orderId}`,
            },
          },
          quantity: 1,
        },
      ],

      client_reference_id: String(orderId),

      metadata: {
        orderId: String(orderId),
        userId: String(userId),
      },

      payment_intent_data: {
        metadata: {
          orderId: String(orderId),
          userId: String(userId),
        },
      },

      success_url:
        `${config.clientUrl}/payment/return` +
        `?provider=stripe&order_id=${orderId}` +
        `&session_id={CHECKOUT_SESSION_ID}`,

      cancel_url:
        `${config.clientUrl}/orders/${orderId}?payment=cancelled`,
    });
  } catch (error) {
    console.error(
      'Stripe Checkout creation failed:',
      error
    );

    throw new HttpError(
      502,
      'Stripe could not create a payment session. Please try again.'
    );
  }

  if (!session.id || !session.url) {
    throw new HttpError(
      502,
      'Stripe returned an invalid Checkout session.'
    );
  }

  // Capture the narrowed URL before entering the transaction.
  const paymentUrl = session.url;

  const expiresAt = session.expires_at
    ? new Date(session.expires_at * 1000)
    : null;

  await sequelize.transaction(async (transaction) => {
    const order = await Order.findOne({
      where: { id: orderId, userId },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    const payment = await Payment.findOne({
      where: { orderId },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (
      !order ||
      order.status !== 'pending' ||
      !payment ||
      payment.provider !== 'stripe' ||
      !payment.providerSelected ||
      payment.status === 'completed' ||
      payment.stripeSessionId
    ) {
      throw new HttpError(
        409,
        'Order or payment changed while initiating Stripe Checkout.'
      );
    }

    payment.stripeSessionId = session.id;
    payment.paymentUrl = paymentUrl;
    payment.expiresAt = expiresAt;
    payment.status = 'pending';

    await payment.save({ transaction });

    await savePaymentAttempt(
      {
        paymentId: payment.id,
        provider: 'stripe',
        stripeSessionId: session.id,
        paymentUrl,
        expiresAt,
      },
      transaction
    );
  });

  res.status(200).json({
    message: 'Stripe Checkout session created successfully.',
    data: {
      orderId,
      provider: 'stripe',
      sessionId: session.id,
      paymentUrl,
      expiresAt,
    },
  });
}

// --------------------------------------------------
// Generic payment initiation
// POST /api/orders/:id/pay
// --------------------------------------------------

export async function initiatePayment(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const orderId = parseId(req.params.id);
    const userId = getUserId(req);
    const provider = parsePaymentProvider(
      req.body?.provider
    );

    if (!orderId) {
      throw new HttpError(400, 'Invalid order ID.');
    }

    await sequelize.transaction(async (transaction) => {
      const order = await Order.findOne({
        where: { id: orderId, userId },
        transaction,
        lock: transaction.LOCK.UPDATE,
      });

      if (!order) {
        throw new HttpError(404, 'Order not found.');
      }

      if (order.status !== 'pending') {
        throw new HttpError(
          400,
          'Only pending orders can be paid.'
        );
      }

      const payment = await Payment.findOne({
        where: { orderId },
        transaction,
        lock: transaction.LOCK.UPDATE,
      });

      if (!payment) {
        throw new HttpError(
          404,
          'Payment record not found.'
        );
      }

      if (payment.status === 'completed') {
        throw new HttpError(
          409,
          'This order has already been paid.'
        );
      }

      if (
        payment.providerSelected &&
        payment.provider !== provider
      ) {
        throw new HttpError(
          409,
          `This order is already assigned to ${payment.provider}. Use the change payment provider endpoint first.`
        );
      }

      if (!payment.providerSelected) {
        payment.provider = provider;
        payment.providerSelected = true;

        await payment.save({ transaction });
      }
    });

    if (provider === 'stripe') {
      await initiateStripePaymentForOrder(req, res);
      return;
    }

    await initiateKhaltiPaymentForOrder(req, res);
  } catch (error) {
    if (res.headersSent) {
      return;
    }

    const result = getErrorResponse(error);

    res.status(result.statusCode).json({
      message: result.message,
    });
  }
}

// --------------------------------------------------
// Change payment provider
// POST /api/orders/:id/change-payment-provider
// Body: { provider: 'khalti' | 'stripe' }
// --------------------------------------------------

export async function changePaymentProvider(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const orderId = parseId(req.params.id);
    const userId = getUserId(req);
    const newProvider = parsePaymentProvider(
      req.body?.provider
    );

    if (!orderId) {
      throw new HttpError(400, 'Invalid order ID.');
    }

    const currentDetails = await sequelize.transaction(
      async (transaction) => {
        const order = await Order.findOne({
          where: { id: orderId, userId },
          transaction,
          lock: transaction.LOCK.UPDATE,
        });

        if (!order) {
          throw new HttpError(404, 'Order not found.');
        }

        if (order.status !== 'pending') {
          throw new HttpError(
            400,
            'Only pending orders can change payment provider.'
          );
        }

        const payment = await Payment.findOne({
          where: { orderId },
          transaction,
          lock: transaction.LOCK.UPDATE,
        });

        if (!payment) {
          throw new HttpError(
            404,
            'Payment record not found.'
          );
        }

        if (payment.status === 'completed') {
          throw new HttpError(
            409,
            'A completed payment cannot change provider.'
          );
        }

        // No provider has been selected yet.
        // Leave the record unchanged until the final transaction.
        if (!payment.providerSelected) {
          return {
            changed: true,
            previousProvider: null as PaymentProvider | null,
            newProvider,
            pidx: payment.pidx,
            stripeSessionId: payment.stripeSessionId,
            amount: toPaisa(payment.amount),
          };
        }

        if (payment.provider === newProvider) {
          return {
            changed: false,
            previousProvider: payment.provider,
            newProvider,
            pidx: payment.pidx,
            stripeSessionId: payment.stripeSessionId,
            amount: toPaisa(payment.amount),
          };
        }

        return {
          changed: true,
          previousProvider: payment.provider,
          newProvider,
          pidx: payment.pidx,
          stripeSessionId: payment.stripeSessionId,
          amount: toPaisa(payment.amount),
        };
      }
    );

    if (!currentDetails.changed) {
      res.status(200).json({
        message: 'This payment provider is already selected.',
        data: {
          orderId,
          provider: newProvider,
        },
      });

      return;
    }

    // Capture values before asynchronous external calls
    // and before entering the final transaction callback.
    const previousProvider =
      currentDetails.previousProvider;

    const previousPidx = currentDetails.pidx;

    const previousStripeSessionId =
      currentDetails.stripeSessionId;

    // Resolve the existing provider's external session
    // before allowing a provider change.
    if (
      previousProvider === 'stripe' &&
      previousStripeSessionId
    ) {
      const stripe = getStripeClient();

      let session: Stripe.Checkout.Session;

      try {
        session =
          await stripe.checkout.sessions.retrieve(
            previousStripeSessionId
          );
      } catch (error) {
        console.error(
          'Stripe session retrieval during provider change failed:',
          error
        );

        throw new HttpError(
          502,
          'Unable to confirm the existing Stripe session. Provider was not changed.'
        );
      }

      validateStripeSession(session, {
        orderId,
        userId,
        amount: currentDetails.amount,
      });

      if (
        session.status === 'complete' &&
        session.payment_status === 'paid'
      ) {
        await completeStripePayment(session);

        throw new HttpError(
          409,
          'This Stripe payment has already completed. Provider cannot be changed.'
        );
      }

      if (session.status === 'complete') {
        throw new HttpError(
          409,
          'Stripe Checkout is complete but payment is not confirmed. Provider cannot be changed.'
        );
      }

      if (session.status === 'open') {
        try {
          await stripe.checkout.sessions.expire(
            session.id
          );
        } catch (error) {
          console.error(
            'Stripe session expiration during provider change failed:',
            error
          );

          throw new HttpError(
            409,
            'The existing Stripe session could not be expired. Provider was not changed.'
          );
        }

        session =
          await stripe.checkout.sessions.retrieve(
            session.id
          );
      }

      if (session.status !== 'expired') {
        throw new HttpError(
          409,
          'Stripe has not confirmed that the existing session expired. Provider was not changed.'
        );
      }
    }
    if (
      previousProvider === 'khalti' &&
      previousPidx
    ) {
      const lookupResponse =
        await lookupKhaltiPayment(previousPidx);

      validateKhaltiLookup(lookupResponse, {
        pidx: previousPidx,
        amount: currentDetails.amount,
      });

      if (lookupResponse.status === 'Completed') {
        if (!lookupResponse.transaction_id) {
          throw new HttpError(
            502,
            'Khalti did not return a transaction ID. Provider was not changed.'
          );
        }

        await completeKhaltiPayment({
          orderId,
          userId,
          pidx: previousPidx,
          transactionId: lookupResponse.transaction_id,
        });

        throw new HttpError(
          409,
          'This Khalti payment has already completed. Provider cannot be changed.'
        );
      }

      if (!isTerminalKhaltiStatus(lookupResponse.status)) {
        throw new HttpError(
          409,
          'Khalti has not confirmed that the existing session is cancelled, failed, or expired. Provider was not changed.'
        );
      }
    }

    // External session is safely resolved.
    // Now update the local payment record and retain
    // the old provider attempt in payment_attempts.
    await sequelize.transaction(async (transaction) => {
      const order = await Order.findOne({
        where: { id: orderId, userId },
        transaction,
        lock: transaction.LOCK.UPDATE,
      });

      const payment = await Payment.findOne({
        where: { orderId },
        transaction,
        lock: transaction.LOCK.UPDATE,
      });

      if (!order || order.status !== 'pending' || !payment) {
        throw new HttpError(
          409,
          'Order or payment changed during provider switching. Refresh and try again.'
        );
      }

      if (payment.status === 'completed') {
        throw new HttpError(
          409,
          'Payment has already completed. Provider cannot be changed.'
        );
      }

      // If there was no previous provider, make sure another
      // request has not selected one in the meantime.
      if (previousProvider === null) {
        if (payment.providerSelected) {
          throw new HttpError(
            409,
            'Another request selected a payment provider. Refresh and try again.'
          );
        }
      } else {
        if (
          !payment.providerSelected ||
          payment.provider !== previousProvider
        ) {
          throw new HttpError(
            409,
            'Payment provider changed during switching. Refresh and try again.'
          );
        }
      }

      // Confirm the session identifiers have not changed.
      if (
        payment.pidx !== previousPidx ||
        payment.stripeSessionId !==
        previousStripeSessionId
      ) {
        throw new HttpError(
          409,
          'Payment session changed during provider switching. Refresh and try again.'
        );
      }

      if (previousProvider === 'khalti' && previousPidx) {
        await updatePaymentAttempt(
          { pidx: previousPidx },
          'failed',
          transaction
        );
      }

      if (
        previousProvider === 'stripe' &&
        previousStripeSessionId
      ) {
        await updatePaymentAttempt(
          {
            stripeSessionId: previousStripeSessionId,
          },
          'failed',
          transaction
        );
      }

      payment.provider = newProvider;
      payment.providerSelected = true;

      payment.pidx = null;
      payment.stripeSessionId = null;
      payment.paymentUrl = null;
      payment.expiresAt = null;

      payment.transactionId = null;
      payment.status = 'pending';

      await payment.save({ transaction });
    });

    res.status(200).json({
      message: 'Payment provider changed successfully.',
      data: {
        orderId,
        previousProvider,
        provider: newProvider,
        paymentStatus: 'pending',
      },
    });
  } catch (error) {
    const result = getErrorResponse(error);

    res.status(result.statusCode).json({
      message: result.message,
    });
  }
}

// --------------------------------------------------
// Khalti verification
// POST /api/orders/:id/verify-payment
// --------------------------------------------------

export async function verifyKhaltiPayment(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const orderId = parseId(req.params.id);
    const userId = getUserId(req);

    if (!orderId) {
      throw new HttpError(400, 'Invalid order ID.');
    }

    const paymentDetails = await sequelize.transaction(
      async (transaction) => {
        const order = await Order.findOne({
          where: { id: orderId, userId },
          transaction,
          lock: transaction.LOCK.UPDATE,
        });

        if (!order) {
          throw new HttpError(404, 'Order not found.');
        }

        const payment = await Payment.findOne({
          where: { orderId },
          transaction,
          lock: transaction.LOCK.UPDATE,
        });

        if (!payment) {
          throw new HttpError(
            404,
            'Payment record not found.'
          );
        }

        if (
          payment.provider !== 'khalti' ||
          !payment.providerSelected
        ) {
          throw new HttpError(
            409,
            'This order is not assigned to Khalti.'
          );
        }

        if (payment.status === 'completed') {
          return {
            alreadyCompleted: true,
            amount: toPaisa(payment.amount),
            pidx: payment.pidx,
            orderStatus: order.status,
          };
        }

        if (
          order.status !== 'pending' ||
          payment.status !== 'pending'
        ) {
          throw new HttpError(
            400,
            'This order is not eligible for payment verification.'
          );
        }

        if (!payment.pidx) {
          throw new HttpError(
            400,
            'No Khalti payment session exists for this order.'
          );
        }

        return {
          alreadyCompleted: false,
          amount: toPaisa(payment.amount),
          pidx: payment.pidx,
          orderStatus: order.status,
        };
      }
    );

    if (paymentDetails.alreadyCompleted) {
      res.status(200).json({
        message: 'Payment has already been verified.',
        data: {
          orderId,
          provider: 'khalti',
          paymentStatus: 'completed',
          orderStatus: paymentDetails.orderStatus,
        },
      });

      return;
    }

    if (!paymentDetails.pidx) {
      throw new HttpError(
        400,
        'No Khalti payment session exists for this order.'
      );
    }

    const lookupResponse =
      await lookupKhaltiPayment(paymentDetails.pidx);

    validateKhaltiLookup(lookupResponse, {
      pidx: paymentDetails.pidx,
      amount: paymentDetails.amount,
    });

    if (lookupResponse.status !== 'Completed') {
      const failedStatuses = [
        'User canceled',
        'Expired',
        'Refunded',
        'Partially refunded',
        'Failed',
        'Canceled',
      ];

      if (failedStatuses.includes(lookupResponse.status)) {
        await sequelize.transaction(async (transaction) => {
          const order = await Order.findOne({
            where: { id: orderId, userId },
            transaction,
            lock: transaction.LOCK.UPDATE,
          });

          const payment = await Payment.findOne({
            where: { orderId },
            transaction,
            lock: transaction.LOCK.UPDATE,
          });

          if (
            order?.status === 'pending' &&
            payment?.status === 'pending' &&
            payment.provider === 'khalti' &&
            payment.pidx === paymentDetails.pidx
          ) {
            const existingPidx = paymentDetails.pidx;

            if (!existingPidx) {
              throw new HttpError(409, 'Khalti payment reference is missing.');
            }
            await updatePaymentAttempt(
              { pidx: existingPidx },
              'failed',
              transaction
            );

            payment.status = 'failed';

            await payment.save({ transaction });
          }
        });
      }

      res.status(200).json({
        message: 'Payment has not been completed.',
        data: {
          orderId,
          provider: 'khalti',
          khaltiStatus: lookupResponse.status,
          paymentStatus: failedStatuses.includes(
            lookupResponse.status
          )
            ? 'failed'
            : 'pending',
        },
      });

      return;
    }

    if (!lookupResponse.transaction_id) {
      throw new HttpError(
        502,
        'Khalti did not return a transaction ID.'
      );
    }

    await completeKhaltiPayment({
      orderId,
      userId,
      pidx: paymentDetails.pidx,
      transactionId: lookupResponse.transaction_id,
    });

    res.status(200).json({
      message: 'Payment verified successfully.',
      data: {
        orderId,
        provider: 'khalti',
        paymentStatus: 'completed',
        orderStatus: 'paid',
        transactionId: lookupResponse.transaction_id,
        currency: 'NPR',
      },
    });
  } catch (error) {
    const result = getErrorResponse(error);

    res.status(result.statusCode).json({
      message: result.message,
    });
  }
}

// --------------------------------------------------
// Stripe verification
// POST /api/orders/:id/verify-stripe-payment
// Body: { sessionId: string }
// --------------------------------------------------

export async function verifyStripePayment(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const orderId = parseId(req.params.id);
    const userId = getUserId(req);
    const sessionId = req.body?.sessionId;

    if (!orderId) {
      throw new HttpError(400, 'Invalid order ID.');
    }

    if (
      typeof sessionId !== 'string' ||
      !sessionId.startsWith('cs_')
    ) {
      throw new HttpError(
        400,
        'A valid Stripe session ID is required.'
      );
    }

    const paymentDetails = await sequelize.transaction(
      async (transaction) => {
        const order = await Order.findOne({
          where: { id: orderId, userId },
          transaction,
          lock: transaction.LOCK.UPDATE,
        });

        if (!order) {
          throw new HttpError(404, 'Order not found.');
        }

        const payment = await Payment.findOne({
          where: { orderId },
          transaction,
          lock: transaction.LOCK.UPDATE,
        });

        if (!payment) {
          throw new HttpError(
            404,
            'Payment record not found.'
          );
        }

        if (
          payment.provider !== 'stripe' ||
          !payment.providerSelected
        ) {
          throw new HttpError(
            409,
            'This order is not assigned to Stripe.'
          );
        }

        if (payment.status === 'completed') {
          return {
            alreadyCompleted: true,
            amount: toPaisa(payment.amount),
            sessionId: payment.stripeSessionId,
          };
        }

        if (
          order.status !== 'pending' ||
          payment.status !== 'pending'
        ) {
          throw new HttpError(
            400,
            'This order is not eligible for Stripe verification.'
          );
        }

        if (payment.stripeSessionId !== sessionId) {
          throw new HttpError(
            409,
            'Stripe session does not match this order.'
          );
        }

        return {
          alreadyCompleted: false,
          amount: toPaisa(payment.amount),
          sessionId: payment.stripeSessionId,
        };
      }
    );

    if (paymentDetails.alreadyCompleted) {
      res.status(200).json({
        message: 'Payment has already been verified.',
        data: {
          orderId,
          provider: 'stripe',
          paymentStatus: 'completed',
          orderStatus: 'paid',
        },
      });

      return;
    }

    if (!paymentDetails.sessionId) {
      throw new HttpError(
        400,
        'No Stripe Checkout session exists for this order.'
      );
    }

    const stripe = getStripeClient();

    let session: Stripe.Checkout.Session;

    try {
      session =
        await stripe.checkout.sessions.retrieve(
          paymentDetails.sessionId
        );
    } catch (error) {
      console.error(
        'Stripe verification retrieval failed:',
        error
      );

      throw new HttpError(
        502,
        'Unable to verify the Stripe payment.'
      );
    }

    validateStripeSession(session, {
      orderId,
      userId,
      amount: paymentDetails.amount,
    });

    if (
      session.status === 'complete' &&
      session.payment_status === 'paid'
    ) {
      await completeStripePayment(session);

      res.status(200).json({
        message: 'Stripe payment verified successfully.',
        data: {
          orderId,
          provider: 'stripe',
          paymentStatus: 'completed',
          orderStatus: 'paid',
          transactionId:
            getStripeTransactionId(session),
          currency: 'NPR',
        },
      });

      return;
    }

    if (session.status === 'expired') {
      await markStripeSessionFailed(session);

      res.status(200).json({
        message: 'Stripe Checkout session expired.',
        data: {
          orderId,
          provider: 'stripe',
          paymentStatus: 'failed',
        },
      });

      return;
    }

    res.status(200).json({
      message: 'Stripe payment has not been completed.',
      data: {
        orderId,
        provider: 'stripe',
        paymentStatus: 'pending',
        stripeStatus: session.status,
        stripePaymentStatus: session.payment_status,
      },
    });
  } catch (error) {
    const result = getErrorResponse(error);

    res.status(result.statusCode).json({
      message: result.message,
    });
  }
}

// --------------------------------------------------
// Stripe webhook
// POST /api/payments/stripe/webhook
// Must use express.raw() before express.json().
// --------------------------------------------------

export async function stripeWebhook(
  req: Request,
  res: Response
): Promise<void> {
  if (!config.stripeWebhookSecret) {
    res.status(500).json({
      message: 'Stripe webhook is not configured.',
    });

    return;
  }

  const signature = req.headers['stripe-signature'];

  if (
    typeof signature !== 'string' ||
    !Buffer.isBuffer(req.body)
  ) {
    res.status(400).json({
      message: 'Invalid Stripe webhook request.',
    });

    return;
  }

  let event: Stripe.Event;

  try {
    const stripe = getStripeClient();

    event = stripe.webhooks.constructEvent(
      req.body,
      signature,
      config.stripeWebhookSecret
    );
  } catch (error) {
    console.error(
      'Stripe webhook signature error:',
      error
    );

    res.status(400).json({
      message: 'Invalid Stripe webhook signature.',
    });

    return;
  }

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session =
          event.data.object as Stripe.Checkout.Session;

        if (session.payment_status === 'paid') {
          await completeStripePayment(session);
        }

        break;
      }

      case 'checkout.session.expired':
      case 'checkout.session.async_payment_failed': {
        const session =
          event.data.object as Stripe.Checkout.Session;

        await markStripeSessionFailed(session);

        break;
      }

      case 'checkout.session.async_payment_succeeded': {
        const session =
          event.data.object as Stripe.Checkout.Session;

        await completeStripePayment(session);

        break;
      }

      default:
        // Other Stripe events are not relevant here.
        break;
    }

    res.status(200).json({
      received: true,
    });
  } catch (error) {
    console.error(
      'Stripe webhook processing error:',
      error
    );

    const result = getErrorResponse(error);

    // Non-2xx allows Stripe to retry webhook delivery.
    res.status(result.statusCode).json({
      message: result.message,
    });
  }
}