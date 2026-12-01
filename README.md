# Smart Campus Lost & Found Management System

A production-ready full-stack **Smart Campus Lost & Found Management System** enhanced with **DevOps**, **DataOps**, **Automated Testing**, **Containerization**, and **Observability (Winston + Prometheus + Grafana)** — while preserving the original frontend design, core REST APIs, and existing database records.

```text
GitHub -> GitHub Actions (Lint + Format + Jest/Supertest + MySQL Integration + Security Scan)
       -> Docker & Docker Compose (App + MySQL 8.0 + Prometheus + Grafana)
       -> DataOps Pipeline (ETVL + Joi Validation + Quality Reports + Migrations + Audit/Lineage + Backups)
```

---

## Architecture Overview

- **Frontend (`frontend/`)**: HTML5, CSS3, and ES6 JavaScript (`index.html`, `report.html`, `browse.html`, `claims.html`, `admin.html`) served directly by the backend with offline fallback support.
- **Primary Backend (`backend/app.js`, `backend/server.js`)**: Node.js + Express REST API with Helmet security headers, gzip compression, Winston structured logging, Prometheus `/metrics`, `/api/health` readiness checks, and dual-dialect database support (`mysql` via `mysql2` for Docker/production and `sqlite` via built-in `node:sqlite` for zero-setup local dev/testing).
- **Legacy Local Fallback (`backend/server.py`, `start_server.bat`)**: Preserved Python `http.server` + SQLite runner with bug fixes applied.
- **Database (`database/`)**: Normalized 3NF relational schema (`Student`, `Location`, `Admin`, `Item`, `Claim`) plus versioned DataOps tables (`schema_migrations`, `AuditLog`, `DataLineage`, `DataQualityReport`, `QuarantineRecord`).
- **Monitoring (`monitoring/`)**: Prometheus scrape config + alert rules + auto-provisioned Grafana datasource and observability dashboard.

For deep dives, see:
- [Project Architecture & Bug Fixes](docs/ARCHITECTURE.md)
- [DevOps & CI/CD Pipeline](docs/DEVOPS_CICD.md)
- [DataOps Pipeline, Quality & Backups](docs/DATAOPS_PIPELINE.md)
- [Monitoring & Production Deployment](docs/MONITORING_AND_DEPLOYMENT.md)

---

## Quick Start

### Option A: Full Docker Compose Stack (App + MySQL 8.0 + Prometheus + Grafana)

1. Copy environment variables:
   ```bash
   cp .env.example .env
   ```
2. Start the entire stack:
   ```bash
   docker-compose up -d --build
   ```
3. Access services:
   - **Web Application**: http://localhost:5000
   - **Health Check**: http://localhost:5000/api/health
   - **Prometheus Metrics**: http://localhost:5000/metrics
   - **Prometheus UI**: http://localhost:9090
   - **Grafana UI**: http://localhost:3000 (default credentials: `admin` / `admin123`)

### Option B: Local Node.js Mode (using existing SQLite database)

1. Install dependencies:
   ```bash
   npm install
   ```
2. Run migrations, quality check, and start server with SQLite:
   ```bash
   # PowerShell
   $env:DB_CLIENT="sqlite"; npm run db:migrate; npm start
   ```
   ```bash
   # Bash / Linux / macOS
   DB_CLIENT=sqlite npm run db:migrate && DB_CLIENT=sqlite npm start
   ```

---

## Key Commands

| Purpose | Command |
|---|---|
| Start production server | `npm start` |
| Start development server | `npm run dev` |
| Run Jest + Supertest suite | `npm test` |
| Run tests with coverage | `npm run test:coverage` |
| Run ESLint check | `npm run lint` |
| Check / fix Prettier formatting | `npm run format:check` / `npm run format` |
| Run dependency security scan | `npm run security:scan` |
| Apply DB migrations / check status | `npm run db:migrate` / `npm run db:migrate:status` |
| Run DataOps ETVL pipeline | `npm run dataops:etl` |
| Generate Data Quality report | `npm run dataops:quality` |
| Create verified DB backup | `npm run db:backup` |
| Restore DB backup (`--confirm` required) | `node scripts/restore.js <backupDir> --confirm` |
| Start Docker stack (dev) | `docker-compose up -d --build` |
| Start Docker stack (production) | `docker-compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build` |
