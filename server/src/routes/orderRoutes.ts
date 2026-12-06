import { Router } from 'express';

import {
  createOrder,
  getOrders,
  getOrderById,
  cancelOrder,
  updateOrderStatus
} from '../controllers/orderController.js';
import {
  initiatePayment,
  verifyKhaltiPayment,
  verifyStripePayment,
} from '../controllers/paymentController.js';

import { authenticate } from '../middleware/authenticate.js';
import { authorizeRole } from '../middleware/authorizeRole.js';
import {
  changePaymentProvider,
} from '../controllers/paymentController.js';

const router = Router();

router.use(authenticate);

router.post('/', createOrder);
router.get('/', getOrders);
router.get('/:id', getOrderById);
router.patch('/:id/cancel', cancelOrder);
router.patch('/:id/status', authorizeRole('admin'), updateOrderStatus);
router.post('/:id/pay', initiatePayment);
router.post('/:id/verify-payment', verifyKhaltiPayment);
router.post('/:id/verify-stripe-payment', verifyStripePayment);
router.post(
  '/:id/change-payment-provider',
  changePaymentProvider
);
export default router;
