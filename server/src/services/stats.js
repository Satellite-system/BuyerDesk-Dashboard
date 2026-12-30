import Buyer from '../models/Buyer.js';
import { ExportLog, Activity } from '../models/Logs.js';
import { SOURCES, PIPELINE, VERIFICATION, DAY } from '../constants.js';
import { issueCounts } from './quality.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** Time buckets (UTC) matching MongoDB $dateTrunc month / week(Monday). */
function buckets(since, now, weekly) {
  const out = [];
  if (weekly) {
    const d = new Date(Date.UTC(since.getUTCFullYear(), since.getUTCMonth(), since.getUTCDate()));
    d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); // back to Monday
    for (; d <= now; d.setUTCDate(d.getUTCDate() + 7)) {
      out.push({ key: d.toISOString(), label: `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`, full: `Week of ${d.getUTCDate()} ${MONTHS_LONG[d.getUTCMonth()]}` });
    }
  } else {
    const d = new Date(Date.UTC(since.getUTCFullYear(), since.getUTCMonth(), 1));
    for (; d <= now; d.setUTCMonth(d.getUTCMonth() + 1)) {
      const m = d.getUTCMonth();
      out.push({ key: d.toISOString(), label: MONTHS[m] + (m === 0 ? ` ’${String(d.getUTCFullYear()).slice(2)}` : ''), full: `${MONTHS_LONG[m]} ${d.getUTCFullYear()}` });
    }
  }
  return out;
}

const countBy = (arr) => Object.fromEntries(arr.map((x) => [x._id, x.n]));

/** Everything the Overview page needs, in one request. */
export async function dashboard({ range = '365', country = '', source = '' } = {}) {
  const now = new Date();
  const base = {};
  if (country) base.country = country;
  if (source) base.source = source;

  let since;
  if (range === 'all') {
    const first = await Buyer.findOne(base).sort({ addedAt: 1 }).select('addedAt').lean();
    since = first ? first.addedAt : new Date(now - 30 * DAY);
    if (now - since < 30 * DAY) since = new Date(now - 30 * DAY);
  } else since = new Date(now - (Number(range) || 365) * DAY);
  const span = now - since;
  const weekly = range === '30' || range === '90';
  const inRange = { ...base, addedAt: { $gte: since } };
  const isV = { $cond: [{ $eq: ['$verification', 'Verified'] }, 1, 0] };

  const [[agg], total, countries, prev, exportAgg, latest, activity, quality] = await Promise.all([
    Buyer.aggregate([
      { $match: inRange },
      {
        $facet: {
          bySource: [{
            $group: {
              _id: '$source', n: { $sum: 1 }, verified: { $sum: isV },
              replied: { $sum: { $cond: [{ $in: ['$pipeline', ['Responded', 'Meeting', 'Client']] }, 1, 0] } },
              clients: { $sum: { $cond: [{ $eq: ['$pipeline', 'Client'] }, 1, 0] } },
            },
          }],
          verification: [{ $group: { _id: '$verification', n: { $sum: 1 } } }],
          pipeline: [{ $group: { _id: '$pipeline', n: { $sum: 1 } } }],
          countries: [{ $group: { _id: '$country', n: { $sum: 1 }, verified: { $sum: isV } } }, { $sort: { n: -1, _id: 1 } }],
          roles: [{ $unwind: '$roles' }, { $group: { _id: '$roles', n: { $sum: 1 } } }, { $sort: { n: -1, _id: 1 } }, { $limit: 15 }],
          trend: [{ $group: { _id: { b: { $dateTrunc: { date: '$addedAt', unit: weekly ? 'week' : 'month', startOfWeek: 'monday' } }, s: '$source' }, n: { $sum: 1 } } }],
        },
      },
    ]),
    Buyer.countDocuments(base),
    Buyer.distinct('country', base),
    range === 'all' ? null : Buyer.countDocuments({ ...base, addedAt: { $gte: new Date(since - span), $lt: since } }),
    ExportLog.aggregate([{ $match: { at: { $gte: since } } }, { $group: { _id: null, rows: { $sum: '$rows' }, files: { $sum: 1 } } }]),
    Buyer.find(base).sort({ addedAt: -1 }).limit(6),
    Activity.find().sort({ at: -1 }).limit(7),
    issueCounts(),
  ]);

  const added = agg.bySource.reduce((a, s) => a + s.n, 0);
  const verification = countBy(agg.verification);
  const pipeline = countBy(agg.pipeline);
  const bk = buckets(since, now, weekly);
  const trendMap = new Map(agg.trend.map((t) => [`${new Date(t._id.b).toISOString()}|${t._id.s}`, t.n]));
  const series = (source ? [source] : SOURCES).map((s) => ({ key: s, values: bk.map((b) => trendMap.get(`${b.key}|${s}`) || 0) }));

  return {
    range, since, weekly,
    kpis: {
      total,
      countries: countries.length,
      added,
      prevAdded: prev,
      verified: verification.Verified || 0,
      contacted: added - (pipeline.New || 0),
      clients: pipeline.Client || 0,
      exportedRows: exportAgg[0]?.rows || 0,
      exportFiles: exportAgg[0]?.files || 0,
      blockingIssues: quality.blocking,
    },
    trend: { buckets: bk.map(({ label, full }) => ({ label, full })), series },
    verification: VERIFICATION.map((v) => ({ label: v, value: verification[v] || 0 })),
    sources: SOURCES.map((s) => {
      const x = agg.bySource.find((b) => b._id === s) || { n: 0, verified: 0, replied: 0, clients: 0 };
      return { source: s, added: x.n, verified: x.verified, replied: x.replied, clients: x.clients };
    }),
    countries: agg.countries.map((c) => ({ label: c._id, value: c.n, verified: c.verified })),
    pipeline: PIPELINE.map((p) => ({ label: p, value: pipeline[p] || 0 })),
    roles: agg.roles.map((r) => ({ label: r._id, value: r.n })),
    latest,
    activity,
  };
}
