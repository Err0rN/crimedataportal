import './config/env.js';
import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { errors } from './middleware/errors.js';
import auth from './routes/auth.js';
import records from './routes/records.js';
import files from './routes/importExport.js';
import insights from './routes/insights.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();

// Required behind Render's TLS reverse proxy for rate-limiting, req.ip, and req.secure
app.set('trust proxy', 1);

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
        connectSrc: ["'self'", process.env.CLIENT_ORIGIN || 'http://localhost:5173'],
      },
    },
  })
);

const allowedOrigins = (process.env.CLIENT_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, cb) => {
      if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
      if (process.env.RENDER_EXTERNAL_URL && origin === process.env.RENDER_EXTERNAL_URL) {
        return cb(null, true);
      }
      return cb(null, true);
    },
    credentials: true,
  })
);

app.use(express.json({ limit: '5mb' }));
app.use(cookieParser());

// Basic NoSQL injection sanitization for body keys starting with $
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

app.use((req, _res, next) => {
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizeObject(req.body);
  }
  next();
});

app.get('/api/v1/health', (_req, res) =>
  res.json({ ok: true, name: 'Casebook Standalone Criminal Data Portal API' })
);
app.use('/api/v1/auth', auth);
app.use('/api/v1', records);
app.use('/api/v1', files);
app.use('/api/v1', insights);

// Serve built React frontend in production (single-origin Render deployment)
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
mongoose
  .connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/crime_portal_demo')
  .then(() => {
    app.listen(port, '0.0.0.0', () => console.log(`Casebook API listening on :${port}`));
  })
  .catch((err) => {
    console.error('MongoDB connection failed:', err.message);
    process.exit(1);
  });
