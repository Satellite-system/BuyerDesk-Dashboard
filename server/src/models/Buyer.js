import mongoose from 'mongoose';
import { SOURCES, PIPELINE, VERIFICATION } from '../constants.js';
import { isEmail, emailKeyOf, nameKeyOf } from '../utils/normalize.js';

const str = { type: String, trim: true, default: '' };

const BuyerSchema = new mongoose.Schema(
  {
    company: { type: String, trim: true, required: [true, 'Company is required'] },
    contact: str,
    title: str,
    email: { type: String, trim: true, lowercase: true, default: '' },
    phone: str,
    linkedin: str,
    website: str,
    country: { type: String, trim: true, required: [true, 'Country is required'], index: true },
    city: str,
    industry: { ...str, index: true },
    size: str,
    roles: { type: [String], default: [] },
    engagement: str,
    notes: str,
    source: { type: String, enum: SOURCES, default: 'Manual', index: true },
    pipeline: { type: String, enum: PIPELINE, default: 'New', index: true },
    verification: { type: String, enum: VERIFICATION, default: 'Unverified', index: true },
    researchSources: { type: [String], default: [] },
    addedAt: { type: Date, default: Date.now, index: true },
    lastContacted: { type: Date, default: null },
    // de-duplication keys, maintained on save
    emailKey: { type: String, default: null, index: true },
    nameKey: { type: String, default: null, index: true },
  },
  { timestamps: true },
);

BuyerSchema.pre('validate', function setKeys(next) {
  this.emailKey = emailKeyOf(this);
  this.nameKey = nameKeyOf(this);
  if (this.email && !isEmail(this.email)) this.verification = 'Invalid';
  if (!this.email && !this.contact) this.invalidate('contact', 'Need an email or a contact name');
  next();
});


BuyerSchema.set('toJSON', {
  versionKey: false,
  transform: (_doc, ret) => {
    ret.id = String(ret._id);
    delete ret._id;
    delete ret.emailKey;
    delete ret.nameKey;
    return ret;
  },
});

export default mongoose.model('Buyer', BuyerSchema);
