import { Router } from 'express';

import {
  getNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  streamNotifications,
} from '../controllers/notificationController.js';

import { authenticate } from '../middleware/authenticate.js';

const router = Router();

router.use(authenticate);

router.get('/', getNotifications);

router.patch('/read-all', markAllNotificationsAsRead);
router.get('/stream', streamNotifications);
router.patch('/:id/read', markNotificationAsRead);

export default router;