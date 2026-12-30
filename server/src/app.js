import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import mongoose from 'mongoose';
import buyers from './routes/buyers.js';
import imports from './routes/imports.js';
import exportsRouter from './routes/exports.js';
import apiExport from './routes/apiExport.js';
import { meta, status, stats, quality, activity, admin } from './routes/misc.js';
import { notFound, errorHandler } from './middleware/errors.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173' }));
  app.use(express.json({ limit: '25mb' }));
  if (process.env.NODE_ENV !== 'test') app.use(morgan('dev'));

  app.get('/api/health', (req, res) => res.json({ ok: true, db: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected' }));
  app.use('/api/meta', meta);
  app.use('/api/status', status);
  app.use('/api/stats', stats);
  app.use('/api/buyers', buyers);
  app.use('/api/quality', quality);
  app.use('/api/imports', imports);
  app.use('/api/exports', exportsRouter);
  app.use('/api/api-export', apiExport);
  app.use('/api/activity', activity);
  app.use('/api/admin', admin);
  app.use('/api', notFound);

  // Production: serve the built React app
  const dist = path.resolve(__dirname, '../../client/dist');
  if (fs.existsSync(dist)) {
    app.use(express.static(dist));
    app.get('*', (req, res) => res.sendFile(path.join(dist, 'index.html')));
  }

  app.use(errorHandler);
  return app;
}
