# Altair Career OS

Version **1.1.0 — Automation & Reliability Update**. A dependency-free, local-first, bilingual (Vietnamese/English) marketing and creative job-search workspace.

## GitHub Pages
Website: https://altair1010.github.io/altair-career-os/

## Features
- Quick Add: paste a Vietnamese or English JD, review extracted fields and save; URL normalization and duplicate detection.
- Opportunities: search, sort, persisted filters and confirmed batch status changes; CSV import preview.
- JD Analysis: heuristic Fit, Priority and data completeness (Confidence); skill aliases, evidence checks, profile recommendations, dynamic checklists and cover-letter drafts.
- Pipeline: seven application states, timestamps, deadline indicators and suggested next steps.
- CV & Portfolio: role-specific text profiles, evidence and references, autosave.
- Dashboard: ranked open opportunities, deadlines, follow-up suggestions and backup reminders.
- Job Sources and GitHub Toolkit: reference directories, profile-based search links, duplicate detection and filters.
- Backup & Audit: validated JSON restore, bounded local recovery snapshot, CSV export, revision conflict detection and audit history.

## Data and privacy
Application data stays in the browser's localStorage (existing key altair-career-os-v1, schema version 2). There is no server-side database, AI API or cross-device sync. Browser origins and profiles have separate storage. Data and backups are not encrypted. Export JSON backups regularly; CSV is a job list, not a complete workspace backup. Never commit private CVs, backups, credentials or tokens.

## Start on MSI
Double-click `index.html`, or run:
```powershell
python -m http.server 4173
```
Open http://localhost:4173.

## Scoring and automation
Fit combines skills (55%), target role (20%), seniority (15%) and work arrangement (10%). Priority combines Fit (65%), deadline urgency (20%) and personal interest (15%); expired deadlines receive zero priority. Confidence describes input completeness, not likelihood of hire. Parsing and evidence checks are heuristic and require review. No automatic application submission, email sending, scraping or background service when the browser is closed.

## Development and tests
No build step or runtime dependencies. Node.js is used only for development tests. The browser tests use an isolated temporary Microsoft Edge profile (Node.js 22+; set EDGE_PATH if needed).
```powershell
node --test tests/core.test.cjs tests/browser.test.cjs
```
The benchmark uses synthetic records, not real applicant data. See the test files for coverage and limitations.
