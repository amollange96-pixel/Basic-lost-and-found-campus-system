# DevOps & CI/CD Documentation

## 1. Version Control & Code Quality

- **Git & GitHub**: `.gitignore`, `.gitattributes` (consistent LF line endings), and `.github/pull_request_template.md`.
- **ESLint (`eslint.config.js`)**: Enforces ES2022 standards, `eqeqeq`, `no-var`, `prefer-const`, and `no-unused-vars` across `backend/`, `scripts/`, `database/migrations/`, and `tests/`.
- **Prettier (`.prettierrc`, `.prettierignore`)**: Standardizes formatting across all backend, script, and test files.

## 2. Automated Testing (`jest.config.js`, `tests/`)

- **Framework**: Jest + Supertest (`npm test`, `npm run test:coverage`).
- **API Integration Tests (`tests/api.test.js`)**:
  - Health readiness (`/api/health`) and Prometheus exposition (`/metrics`).
  - Dashboard aggregations, item search/filters, smart-matching, Joi validation errors.
  - End-to-end atomic TCL transaction test for claim approval and competing claim rejection.
- **DataOps Tests (`tests/dataops.test.js`)**:
  - Migration idempotency and checksum verification.
  - ETVL transformation, deduplication, and quarantine behavior.
  - Data quality anomaly detection.
  - Backup manifest SHA-256 verification and full restore recovery.

## 3. GitHub Actions CI/CD Pipeline (`.github/workflows/ci-cd.yml`)

1. **`quality-and-tests`**: Runs `npm ci`, ESLint, Prettier check, Jest/Supertest with coverage, and DataOps CLI smoke tests (migrations, ETVL, quality check, backup), uploading `coverage/` and `reports/` artifacts.
2. **`mysql-integration`**: Spins up a `mysql:8.0` service container, runs migrations, ETVL, quality checks, backups, and Supertest verification against real MySQL 8.0.
3. **`security-scan`**: Runs `npm audit --audit-level=high` and scans the built Docker image with **Trivy** (`aquasecurity/trivy-action`) failing on `CRITICAL` vulnerabilities.
4. **`docker-build-and-deploy`**: Runs on pushes to `main` after all checks pass; builds and pushes the container image to GitHub Container Registry (`ghcr.io`) and validates the production Compose config.
