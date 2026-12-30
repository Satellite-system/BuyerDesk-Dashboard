# BuyerDesk: International Buyer Data Import & Export Dashboard (MERN)

A **MongoDB · Express · React · Node.js** dashboard for recruitment and staffing business-development teams to **collect, clean, analyse and export international buyer (client) data**. It is based on the training video *"API Export & Manual Export Tricks to Get Buyers in Different Countries"*.

---

## Quick start

Requirements: **Node.js 18+** (tested on Node 22). MongoDB is optional; see below.

```bash
npm run install:all     # installs root, server and client dependencies
npm run dev             # API on http://localhost:5000 + React on http://localhost:5173
```

Open **http://localhost:5173**.

### Database options
| Option | How |
|---|---|
| **Embedded (default)** | Leave `MONGO_URI` empty in `server/.env`. A real MongoDB 7 server starts automatically and stores data in `server/.mongo-data/`. The first run downloads the MongoDB binary (about 600 MB, once). |
| **Local MongoDB / Docker** | `docker compose up -d`, then set `MONGO_URI=mongodb://127.0.0.1:27017/buyerdesk` |
| **MongoDB Atlas** | Set `MONGO_URI=mongodb+srv://<user>:<password>@<cluster>.mongodb.net/buyerdesk` |

On first start with an empty database, the server loads **generated sample data**: about 350 fictional buyers with `.example` emails, plus import, export and API history. Use **Reset data…** in the sidebar to start with an empty database, or run `npm run seed` (`npm run seed -- --empty`). Stop the dev server before running the seed script against the embedded database.

### Production
```bash
npm run build           # builds the React app into client/dist
npm start               # Express serves the API and the built app on http://localhost:5000
```

---

## 1. Requirement analysis (from the video)

The video teaches US staffing and recruitment BD people how to find **buyers** (client companies that hire contractors or employees) in different countries, using two techniques:

| Technique in the video | Meaning | What the dashboard provides |
|---|---|---|
| **API export** | Pull buyer records automatically from a data provider's API | Provider setup and filters (country, industry, decision-maker title, size), a server-side pull, review with duplicate flags, save, and a job log |
| **Manual export** | Research buyers by hand (LinkedIn, job boards, company sites) | Entry form, live duplicate check, "where I found this buyer" checklist, research guide |
| **Organising data in Excel** | Buyer lists live in spreadsheets | Import **.xlsx**, CSV, TSV, JSON or pasted rows with column mapping. Export to real **.xlsx**, CSV or JSON |
| **Buyer database** | One place for all buyers | Search, filters, sorting, paging, editing, bulk actions |
| **Pro tip: verify contacts, keep relevant data** | Bad data wastes outreach | Verification status, invalid-email detection, duplicate detection, a data-quality work queue |
| **Multi-country** | Target buyers by country | Country filters and chart, country-name normalisation (USA/US/UK/UAE…) |
| **BD outcome** | Buyers become clients | Pipeline: New → Contacted → Responded → Meeting → Client |

**Users:** bench sales recruiters, BD managers, staffing agency owners and beginners in global staffing.

---

## 2. Screens (React)

| Route | Screen |
|---|---|
| `/` | **Overview.** KPIs (buyers, added in period with change vs the previous period, % verified, clients won, records exported, blocking issues). Charts: added over time by source, verification split, source performance (API vs Manual vs Import), buyers by country (click to filter), pipeline, in-demand roles. Also recent activity and the latest buyers. Filters for date range, country and source. Each chart has a **Table** view. |
| `/buyers` | **Buyer database.** Search, filters, sortable columns (stage and verification sort in workflow order), paging, click a row to edit, log contact. Bulk actions on selected rows or "all matching": verify, move stage, export, delete. |
| `/quality` | **Data quality.** Duplicates, invalid or missing emails, unverified contacts, thin records and stale leads, with one-click fixes and "Remove all duplicates" (keeps the oldest copy). |
| `/api-export` | **API export.** Demo Buyer API (simulated provider) or **Custom REST endpoint** (URL, auth header, key, JSON path; fields are auto-mapped). Requests run on the server, so the browser's cross-site limits don't apply and the key is never stored. Includes a review table and a job log. |
| `/manual` | **Manual export.** Research entry form with a duplicate warning, research-source checklist, workflow guide and recent entries. |
| `/import` | **Import file.** Upload (drag and drop) or paste, auto column mapping, a server-side dry-run review (Ready / Invalid email / Duplicate / Skipped), skip or update duplicates, template download, history. |
| `/export` | **Export.** Scope (all, current filter, verified, selected), narrow by country or stage, column presets, format (xlsx, csv, json), live preview, history. |

---

## 3. REST API (Express)

| Method & path | Purpose |
|---|---|
| `GET /api/health` | Server and DB status |
| `GET /api/meta` | Reference lists (countries, industries, stages, fields, export columns…) |
| `GET /api/status` | Sample-data flag and blocking-issue count (sidebar badge) |
| `GET /api/stats/dashboard?range=30\|90\|365\|all&country&source` | All Overview data (MongoDB `$facet` aggregation) |
| `GET /api/buyers?q&country&industry&source&pipeline&verification&sort&dir&page&limit` | Paged, sorted list |
| `POST /api/buyers` | Create (manual). Returns **409** with the existing record on a duplicate unless `?force=1` |
| `GET / PATCH / DELETE /api/buyers/:id` | Read, update, delete |
| `POST /api/buyers/:id/contact` | Log an outreach today |
| `POST /api/buyers/check-duplicate` | Live duplicate check |
| `POST /api/buyers/bulk` | `{ ids \| filter, action: verify\|stage\|delete, stage }` |
| `GET /api/quality?type=` · `POST /api/quality/remove-duplicates` | Data-quality queue |
| `POST /api/imports/parse` | Multipart `file` (.xlsx/.csv/.tsv/.json) or `{ text }`, returning headers, rows and an auto map |
| `POST /api/imports/run` | `{ rows, map, mode, verification, dryRun }`, a review or the import itself |
| `GET /api/imports` | Import history |
| `POST /api/exports/preview` · `POST /api/exports` | Preview, or download a file (xlsx via ExcelJS, csv, json) |
| `GET /api/exports` | Export history |
| `POST /api/api-export/run` · `POST /api/api-export/:jobId/save` · `GET /api/api-export/jobs` | API export pull, save, job log |
| `GET /api/activity` · `POST /api/admin/reset` | Activity feed, reset (`{ mode: sample\|empty }`) |

## 4. Data model (Mongoose)

**Buyer:** company*, contact, title, email, phone, linkedin, website, country*, city, industry, size, roles[], engagement (C2C/W2/Full-time/Contract-to-hire), notes, source (API/Manual/Import), pipeline, verification (Verified/Unverified/Invalid), researchSources[], addedAt, lastContacted, plus the indexed de-dup keys `emailKey` and `nameKey` (company + contact). A record needs an email or a contact name. An invalid email automatically sets verification to *Invalid*.

**Logs:** `ApiJob`, `ImportLog`, `ExportLog`, `Activity`, `Setting`.

---

## 5. Project structure

```
package.json             root scripts (dev runs both with concurrently)
docker-compose.yml       optional MongoDB
server/
  .env.example           PORT, MONGO_URI, SEED_ON_EMPTY, CLIENT_ORIGIN
  src/index.js           bootstrap: connect DB, seed if empty, listen
  src/app.js             Express app, routes, serves client/dist in production
  src/config/db.js       MONGO_URI or the embedded MongoDB
  src/constants.js       reference lists and field definitions
  src/models/            Buyer, ApiJob, ImportLog, ExportLog, Activity, Setting
  src/routes/            buyers, imports, exports, apiExport, misc (meta/status/stats/quality/activity/admin)
  src/services/          buyers (filters, list, upsert/de-dup), stats, quality, seed
  src/utils/             normalize (clean/validate/de-dup keys), files (CSV/JSON/XLSX), generator (sample data)
client/
  vite.config.js         dev proxy /api/ → :5000
  src/main.jsx           router
  src/lib/               api client, app context, formatting
  src/components/        Layout, Charts (SVG + tooltips), BuyerForm/Editor, UI bits
  src/pages/             Dashboard, Buyers, Quality, ApiExport, ManualEntry, Import, Export
```

## 6. Notes
- **Custom API provider:** the server fetches the URL. Only http and https are allowed, there's a 15-second timeout and at most 1,000 records. The API key is sent with that one request only.
- **No authentication yet.** For team use behind a public URL, add login (for example JWT) and per-user ownership before deploying.
- **Video analysis:** YouTube blocked the transcript. These requirements come from the video's title, description and tags.
