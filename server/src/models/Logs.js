import mongoose from 'mongoose';

const json = {
  versionKey: false,
  transform: (_d, r) => { r.id = String(r._id); delete r._id; return r; },
};
const opts = { toJSON: json };

/** One API export run (pull from a data provider). The API key is never stored. */
export const ApiJob = mongoose.model('ApiJob', new mongoose.Schema({
  at: { type: Date, default: Date.now, index: true },
  provider: String,
  query: String,
  fetched: { type: Number, default: 0 },
  saved: { type: Number, default: 0 },
  duplicates: { type: Number, default: 0 },
  status: { type: String, enum: ['Fetched', 'Completed', 'Failed'], default: 'Fetched' },
  error: String,
}, opts));

export const ImportLog = mongoose.model('ImportLog', new mongoose.Schema({
  at: { type: Date, default: Date.now, index: true },
  file: String,
  rows: Number,
  added: Number,
  updated: Number,
  skipped: Number,
}, opts));

export const ExportLog = mongoose.model('ExportLog', new mongoose.Schema({
  at: { type: Date, default: Date.now, index: true },
  format: String,
  rows: Number,
  scope: String,
  file: String,
}, opts));

export const Activity = mongoose.model('Activity', new mongoose.Schema({
  at: { type: Date, default: Date.now, index: true },
  type: { type: String, enum: ['import', 'export', 'api', 'manual', 'edit'] },
  text: String,
}, opts));

/** Single settings document: whether the database holds generated sample data. */
export const Setting = mongoose.model('Setting', new mongoose.Schema({
  _id: { type: String, default: 'app' },
  sample: { type: Boolean, default: false },
}));

export const logActivity = (type, text) => Activity.create({ type, text });
