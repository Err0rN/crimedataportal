import './config/env.js';
import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import cookieParser from 'cookie-parser';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { errors } from './middleware/errors.js';
import auth from './routes/auth.js';
import records from './routes/records.js';
import files from './routes/importExport.js';
import hrms from './routes/hrms.js';
import court from './routes/court.js';
import citizen from './routes/citizen.js';
import operations from './routes/operations.js';
import adminOps from './routes/adminOps.js';
import insights from './routes/insights.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();

app.set('trust proxy', 1);

const allowedOrigins = new Set(
  [
    ...(process.env.CLIENT_ORIGIN || 'http://localhost:5173')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    ...(process.env.RENDER_EXTERNAL_URL ? [process.env.RENDER_EXTERNAL_URL.trim()] : []),
  ]
);

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
        imgSrc: ["'self'", 'data:', 'blob:'],
        connectSrc: ["'self'", ...allowedOrigins],
      },
    },
  })
);

app.use(
  cors({
    origin: (origin, cb) => {
      if (!origin || allowedOrigins.has(origin)) return cb(null, true);
      return cb(new Error(`Origin ${origin} not allowed by CORS`));
    },
    credentials: true,
  })
);

app.use(express.json({ limit: '10mb' }));
app.use(cookieParser());

function sanitizeObject(obj: unknown): unknown {
  if (Array.isArray(obj)) return obj.map(sanitizeObject);
  if (obj && typeof obj === 'object') {
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
      if (k.startsWith('$') || k.includes('.')) continue;
      clean[k] = sanitizeObject(v);
    }
    return clean;
  }
  return obj;
}

function sanitizeInPlace(obj: Record<string, unknown>) {
  for (const key of Object.keys(obj)) {
    if (key.startsWith('$') || key.includes('.')) {
      delete obj[key];
    } else {
      obj[key] = sanitizeObject(obj[key]);
    }
  }
}

app.use((req, _res, next) => {
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizeObject(req.body);
  }
  if (req.query && typeof req.query === 'object') {
    sanitizeInPlace(req.query as Record<string, unknown>);
  }
  if (req.params && typeof req.params === 'object') {
    sanitizeInPlace(req.params as Record<string, unknown>);
  }
  next();
});

app.get('/api/v1/health', (_req, res) =>
  res.json({
    ok: mongoose.connection.readyState === 1,
    dbState: mongoose.connection.readyState,
    name: 'Casebook Standalone Criminal Data Portal API',
  })
);
const heavyOpLimit = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many import/export requests; please wait a minute.' },
});

app.use('/api/v1/import', heavyOpLimit);
app.use('/api/v1/export', heavyOpLimit);
app.use('/api/v1/auth', auth);
app.use('/api/v1', records);
app.use('/api/v1', files);
app.use('/api/v1', insights);
app.use('/api/v1/hrms', hrms);
app.use('/api/v1/court', court);
app.use('/api/v1/citizen', citizen);
app.use('/api/v1', operations);
app.use('/api/v1', adminOps);

const clientDistCandidates = [
  path.resolve(__dirname, '../../client/dist'),
  path.resolve(process.cwd(), 'client/dist'),
  path.resolve(process.cwd(), '../client/dist'),
];
const clientDist = clientDistCandidates.find((p) => fs.existsSync(path.join(p, 'index.html')));

if (clientDist) {
  app.use(express.static(clientDist));
  app.use((req, res, next) => {
    if (req.method === 'GET' && !req.path.startsWith('/api')) {
      return res.sendFile(path.join(clientDist, 'index.html'));
    }
    next();
  });
}

app.use(errors);

const port = Number(process.env.PORT) || 4000;
const mongoUri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/crime_portal_demo';

async function connectWithRetry(attempt = 1): Promise<void> {
  try {
    await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: 10_000,
      maxPoolSize: 20,
    });
    console.log('MongoDB connected');
  } catch (err: any) {
    const delay = Math.min(30_000, 1000 * 2 ** (attempt - 1));
    console.error(`MongoDB connection attempt ${attempt} failed (${err.message}); retrying in ${delay}ms`);
    await new Promise((r) => setTimeout(r, delay));
    return connectWithRetry(attempt + 1);
  }
}

connectWithRetry().then(() => {
  const server = app.listen(port, '0.0.0.0', () =>
    console.log(`Casebook API listening on :${port}`)
  );

  const shutdown = (signal: string) => {
    console.log(`${signal} received; shutting down gracefully…`);
    server.close(async () => {
      await mongoose.disconnect();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
});
