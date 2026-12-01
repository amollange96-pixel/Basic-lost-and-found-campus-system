# Project Architecture & Analysis

## 1. Existing System Analysis

Inspection of the repository revealed a dual-backend structure:

1. **Primary Application Stack (`backend/server.js`, `package.json`, `database/schema.sql`)**:
   - **Runtime**: Node.js + Express (`express`, `cors`, `dotenv`, `mysql2`).
   - **Database**: MySQL 8.0 normalized 3NF schema (`Student`, `Location`, `Admin`, `Item`, `Claim`).
   - **Frontend**: Static HTML5/CSS3/Vanilla JS (`frontend/*.html`, `frontend/js/*.js`) with built-in sample-data fallback.
2. **Local Zero-Dependency Runner (`backend/server.py`, `start_server.bat`)**:
   - Python `http.server` + SQLite (`database/campus_lost_found.sqlite3`) containing live user-submitted records (10 students, 6 locations, 2 admins, 16 items, 10 claims).

To unify both environments without breaking existing functionality or losing SQLite records:
- `backend/db.js` implements a **dual-dialect adapter** (`DB_CLIENT=mysql` for Docker/MySQL 8.0 production, `DB_CLIENT=sqlite` using Node's built-in `node:sqlite` for local development and fast isolated CI/Jest tests).
- `backend/app.js` exports the Express app cleanly for both `backend/server.js` and Supertest integration tests.
- `backend/server.py` was preserved and bug-fixed for `start_server.bat` users.

---

## 2. Bugs Identified & Fixed

1. **API 404 returning HTML (`backend/app.js`)**: Unknown `/api/*` paths previously fell through to `app.get('*', ...)` and returned `index.html`. Added explicit `/api` JSON 404 handler.
2. **`mysql2` `undefined` bind error (`backend/controllers/itemController.js`)**: `PUT /api/items/:id` previously passed `undefined` into `COALESCE(?, col)` when optional fields were omitted. Normalized optional fields to `null`.
3. **Claims accepted on closed/claimed items (`backend/controllers/claimController.js`)**: `createClaim` queried `item_status` but never checked `item_status === 'OPEN'`. Enforced status validation, FK checks, and `409 Conflict` when re-reviewing already processed claims.
4. **Top-level unawaited DB connection IIFE (`backend/db.js`)**: Removed unawaited startup IIFE that leaked handles during tests; replaced with explicit `testConnection()` and `closePool()`.
5. **Browse `?id=` inspection & XSS/quote escaping (`frontend/js/items.js`)**:
   - `browse.html?id=<id>` now filters to the inspected item and resets cleanly when Reset is clicked.
   - Replaced inline string-interpolated `onclick="openClaimModal(..., '${title}')"` with safe map lookup `openClaimModalById(itemId)`.
   - Differentiated HTTP `4xx` validation errors from network errors so validation rejections are surfaced instead of falling back to fake local success.
6. **Python fallback gaps (`backend/server.py`)**: Enabled `PRAGMA foreign_keys = ON`, added `/api/health` and `/api/items/<id>`, added input/status validation, enabled `allow_reuse_address`, and fixed static path traversal checks.
