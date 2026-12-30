import Buyer from '../models/Buyer.js';
import { ApiJob, ImportLog, ExportLog, Activity, Setting } from '../models/Logs.js';
import { sampleData } from '../utils/generator.js';

/** Wipe every collection. With sample=true, load a year of generated sample data. */
export async function resetDatabase({ sample = true } = {}) {
  await Promise.all([Buyer.deleteMany({}), ApiJob.deleteMany({}), ImportLog.deleteMany({}), ExportLog.deleteMany({}), Activity.deleteMany({})]);
  if (sample) {
    const d = sampleData();
    await Buyer.insertMany(d.buyers);
    await Promise.all([ApiJob.insertMany(d.apiJobs), ImportLog.insertMany(d.imports), ExportLog.insertMany(d.exports), Activity.insertMany(d.activity)]);
  }
  await Setting.findByIdAndUpdate('app', { sample }, { upsert: true });
  return { sample, buyers: await Buyer.countDocuments() };
}

export async function seedIfEmpty() {
  if (String(process.env.SEED_ON_EMPTY ?? 'true') === 'false') return;
  const [buyers, setting] = await Promise.all([Buyer.countDocuments(), Setting.findById('app')]);
  if (buyers === 0 && !setting) {
    const r = await resetDatabase({ sample: true });
    console.log(`[seed] empty database: loaded ${r.buyers} sample buyers`);
  }
}
