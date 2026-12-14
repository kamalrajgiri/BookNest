import express, { Application, Request, Response, NextFunction } from 'express';
import { config } from './config/env.js';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import authRoutes from './routes/authRoutes.js';
import bookRoutes from './routes/bookRoutes.js';
import cartRoutes from './routes/cartRoutes.js';
import wishlistRoutes from './routes/wishlistRoutes.js';
import orderRoutes from './routes/orderRoutes.js';
import reviewRoutes from './routes/reviewRoutes.js';
import { stripeWebhook } from './controllers/paymentController.js';
import notificationRoutes from './routes/notificationRoutes.js';


const app: Application = express();
// Railway runs behind a proxy; needed so rate limiting sees real client IPs.
app.set('trust proxy', 1);

app.use(helmet());

const allowedOrigins = [
  config.clientUrl,
  ...(config.nodeEnv === 'development' ? ['http://localhost:5173'] : []),
];
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error('Not allowed by CORS'));
      }
    },
    credentials: true,
  })
);
app.use(cors({ origin: process.env.CLIENT_URL, credentials: true }));

app.post('/api/payments/stripe/webhook',
  express.raw({ type: 'application/json' }),
  stripeWebhook
);

app.use(express.json());
app.use(cookieParser());

app.get('/health', (_req: Request, res: Response) => {
  res.status(200).send('ok');
});
app.get('/api/health', (req: Request, res: Response) => {
  res.status(200).json({
    status: true,
    message: 'BookNest API is running',
    environment: process.env.NODE_ENV ?? 'development',
  });
});



function createLimiter(windowMinutes: number, max: number, message: string) {
  return rateLimit({
    windowMs: windowMinutes * 60 * 1000,
    limit: max,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message },
  });
}

app.use('/api/auth/login', createLimiter(15, 20, 'Too many login attempts. Please try again later.'));
app.use('/api/auth/register', createLimiter(60, 20, 'Too many registration attempts. Please try again later.'));
app.use('/api/auth/verify-email', createLimiter(15, 20, 'Too many verification attempts. Please try again later.'));
app.use('/api/auth/resend-verification', createLimiter(60, 10, 'Too many requests. Please try again later.'));

app.use('/api/auth', authRoutes);
app.use('/api/books', bookRoutes);
app.use('/api/cart', cartRoutes);
app.use('/api/wishlist', wishlistRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/notifications', notificationRoutes);


app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
  if (res.headersSent) {
    next(err);
    return;
  }

  const message = err instanceof Error ? err.message : 'Internal server error.';
  const status = message === 'Not allowed by CORS' ? 403 : 500;

  if (status === 500) {
    console.error('[server]: Unhandled error:', err);
  }

  res.status(status).json({
    message: status === 500 ? 'Internal server error.' : message,
  });
});

export default app;