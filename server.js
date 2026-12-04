import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import cors from 'cors';
import { noStore } from './middleware/cacheControl.js';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import compression from 'compression';
import dotenv from 'dotenv';
dotenv.config();

import connectDB from './config/db.js';
import mongoose from 'mongoose';
import { startPricingAgentWorker } from './services/cashify/batchWorker.js';
import { clearStaleQuoteCache } from './utils/pricingQuizService.js';
import { ensureActiveCities } from './services/ensureActiveCities.js';
import { getAllowedOrigins, isAllowedOrigin } from './config/origins.js';
import errorHandler from './middleware/errorHandler.js';
import { initChatSocket } from './socket/chatSocket.js';
import { globalLimiter, orderCreateLimiter } from './middleware/rateLimits.js';
import { logSecurityEvent } from './utils/logSecurityEvent.js';
import { uploadLeadImage } from './middleware/upload.js';
import { uploadLeadPhoto as handleLeadPhotoUpload } from './controllers/lead.controller.js';

import authRoutes from './routes/auth.routes.js';
import deviceRoutes from './routes/device.routes.js';
import orderRoutes from './routes/order.routes.js';
import userRoutes from './routes/user.routes.js';
import adminRoutes from './routes/admin.routes.js';
import ceoRoutes from './routes/ceo.routes.js';
import partnerRoutes from './routes/partner.routes.js';
import pincodeRoutes from './routes/pincode.routes.js';
import eventRoutes from './routes/event.routes.js';
import offerRoutes from './routes/offer.routes.js';
import buyRoutes from './routes/buy.routes.js';
import repairRoutes from './routes/repair.routes.js';
import leadRoutes from './routes/lead.routes.js';
import chatRoutes from './routes/chat.routes.js';
import vendorRoutes from './routes/vendor.routes.js';
import appSettingsRoutes from './routes/appSettings.routes.js';
import categoryQuizRoutes from './routes/categoryQuiz.routes.js';
import valuationRoutes from './routes/valuation.routes.js';
import callRoutes from './routes/call.routes.js';
import { razorpayWebhook } from './controllers/razorpayWebhook.controller.js';

const app = express();
const server = http.createServer(app);

let agentBootPromise = null;
function startAgentAfterCacheReset() {
  if (agentBootPromise) return agentBootPromise;
  agentBootPromise = (async () => {
    try {
      const result = await clearStaleQuoteCache();
      if (!result.alreadyCleared) {
        console.log(`Cleared ${result.cleared} locked quiz prices. Next orders will run a fresh Cashify quote.`);
      }
    } catch (err) {
      console.error('Quote cache reset failed:', err.message);
    }
    startPricingAgentWorker();
  })();
  return agentBootPromise;
}

connectDB().then((connected) => {
  if (connected) startAgentAfterCacheReset();
});
mongoose.connection.on('connected', () => {
  startAgentAfterCacheReset();
  ensureActiveCities().catch((err) => {
    console.error('Active city setup failed:', err.message);
  });
});
initChatSocket(server, app);

app.set('trust proxy', 1);

app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
}));

// Response compression (gzip/deflate; br on Node builds where compression supports it).
// Sits before routes so JSON from every endpoint is covered. Bodies under 1 kB are
// sent as-is since the gzip framing overhead isn't worth it. Clients (or nginx) can
// opt out with an `x-no-compression` header. Socket.io attaches to the raw http
// server, not Express, so it is unaffected. compression adds `Vary: Accept-Encoding`
// so caches keep encoded and identity copies apart, and nginx passes an already
// encoded body through untouched (its gzip module skips responses with Content-Encoding).
app.use(compression({
  threshold: 1024,
  filter(req, res) {
    if (req.headers['x-no-compression']) return false;
    const type = res.getHeader('Content-Type');
    if (type && String(type).includes('text/event-stream')) return false;
    return compression.filter(req, res);
  },
}));

app.use(cors({
  origin(origin, callback) {
    // Mobile apps and server-to-server often omit Origin
    if (!origin) {
      callback(null, true);
      return;
    }
    if (isAllowedOrigin(origin)) {
      callback(null, true);
      return;
    }
    logSecurityEvent({
      type: 'cors_blocked',
      ip: '',
      path: '',
      meta: { origin },
    }).catch(() => {});
    callback(null, false);
  },
  credentials: true,
}));

app.get('/api/health', (req, res) => {
  const dbState = mongoose.connection.readyState;
  const dbLabels = ['disconnected', 'connected', 'connecting', 'disconnecting'];
  const db = dbLabels[dbState] || 'unknown';
  res.status(dbState === 1 ? 200 : 503).json({
    status: dbState === 1 ? 'ok' : 'degraded',
    db,
    mongoUriConfigured: Boolean(process.env.MONGO_URI || process.env.MONGODB_URI),
    timestamp: new Date().toISOString(),
    allowedOrigins: getAllowedOrigins().length,
  });
});

app.use(globalLimiter);

// Razorpay webhook needs the raw body for signature verification
app.post(
  '/api/webhooks/razorpay',
  express.raw({ type: 'application/json' }),
  razorpayWebhook,
);

app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ extended: true, limit: '15mb' }));
app.use(cookieParser());

// Public lead photo upload (works even if /api/leads isn't wired on an older deploy)
app.post(
  '/api/uploads/lead-photo',
  orderCreateLimiter,
  uploadLeadImage.single('photo'),
  handleLeadPhotoUpload,
);

// Local uploaded media (images/videos) — upload routes keep their own multer limits
app.use('/api/uploads', express.static(path.join(path.dirname(fileURLToPath(import.meta.url)), 'uploads')));

app.use('/api/auth', authRoutes);
app.use('/api/devices', deviceRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/users', userRoutes);
app.use('/api/admin', noStore, adminRoutes);
app.use('/api/ceo', noStore, ceoRoutes);
app.use('/api/partners', partnerRoutes);
app.use('/api/pincodes', pincodeRoutes);
app.use('/api/events', eventRoutes);
app.use('/api/offers', offerRoutes);
app.use('/api/buy', buyRoutes);
app.use('/api/repair', repairRoutes);
app.use('/api/leads', leadRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/vendor', vendorRoutes);
app.use('/api/app-settings', appSettingsRoutes);
app.use('/api/category-quizzes', categoryQuizRoutes);
app.use('/api/valuation', valuationRoutes);
app.use('/api/calls', callRoutes);

app.use(errorHandler);

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
