import cors, { CorsOptions } from 'cors';
import express, { Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import mongoose from 'mongoose';
import globalErrorHandler from './app/middlewares/globalErrorHandler';
import router from './routes';
import { Morgan } from './shared/morgen';
import session from 'express-session';
import requestIp from 'request-ip';
import config from './config';
import { handleChunkUpload } from './helpers/handleChunkUpload';
import { fileStreamHandler } from './helpers/fileStreamingHelper';
import { handleStripeWebhook } from './webhooks/handleStripeWebhook';
import { handleVeriffWebhook } from './webhooks/handleVeriffWebhook';
import { globalLimiter } from './app/middlewares/rateLimiters';
import auth from './app/middlewares/auth';
const app = express();

// behind nginx / a proxy in staging & production
app.set('trust proxy', 1);

// CORS: mobile clients send no Origin. In non-production every origin is
// allowed (incl. Flutter web on http://localhost:<any port>). In production
// only CORS_ORIGINS (comma separated) plus localhost-free origins are allowed.
const allowedOrigins = (process.env.CORS_ORIGINS || '')
  .split(',')
  .map(o => o.trim())
  .filter(Boolean);
const corsOptions: CorsOptions = {
  origin: (origin, callback) => {
    if (!origin || config.node_env !== 'production') return callback(null, true);
    if (!allowedOrigins.length || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(null, false);
  },
  credentials: true,
};
app.use(cors(corsOptions));
app.options('*', cors(corsOptions));

app.use(session({
    secret: process.env.SESSION_SECRET || "your_secret_key",
    resave: false,
    saveUninitialized: false,
    cookie: { secure: false } // Secure should be true in production with HTTPS
}));
app.use(requestIp.mw());
app.use(globalLimiter);
//morgan
app.use(Morgan.successHandler);
app.use(Morgan.errorHandler);

//body parser
app.post(
  '/api/v1/stripe/webhook',
  express.raw({ type: 'application/json' }),
  handleStripeWebhook
);
// Veriff identity decision webhook (HMAC over the raw body)
app.post(
  '/api/v1/veriff/webhook',
  express.raw({ type: '*/*', limit: '1mb' }),
  handleVeriffWebhook
);
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));
// every handler can rely on req.body being an object
app.use((req, _res, next) => {
  if (req.body === undefined || req.body === null || typeof req.body !== 'object') {
    req.body = {};
  }
  next();
});

//health check
const healthHandler = (req: Request, res: Response) => {
  const dbUp = mongoose.connection.readyState === 1;
  res.status(dbUp ? StatusCodes.OK : StatusCodes.SERVICE_UNAVAILABLE).json({
    success: dbUp,
    message: dbUp ? 'OK' : 'Database unavailable',
    db: dbUp ? 'up' : 'down',
    uptime: Math.round(process.uptime()),
    env: config.node_env,
    timestamp: new Date().toISOString(),
  });
};
app.get('/health', healthHandler);
app.get('/api/v1/health', healthHandler);

//file retrieve
app.use("/files/:folder/:file",fileStreamHandler);
// app.use(express.static('uploads'));
//router
app.post('/api/v1/upload/chunk', auth(), handleChunkUpload);
app.use('/api/v1', router);

//live response
app.get('/', (req: Request, res: Response) => {
  res.json({
    success: true,
    message: 'Seluna API is running',
    data: { api: '/api/v1', health: '/health', time: new Date().toISOString() },
  });
});

//global error handle
app.use(globalErrorHandler);

//handle not found route;
app.use((req, res) => {
  res.status(StatusCodes.NOT_FOUND).json({
    success: false,
    code: 'NOT_FOUND',
    message: 'Not found',
    errorMessages: [
      {
        path: req.originalUrl,
        message: "API DOESN'T EXIST",
      },
    ],
  });
});

export default app;
