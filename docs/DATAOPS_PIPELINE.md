# DataOps Pipeline, Quality & Governance

## 1. Automated Schema Validation (`backend/dataops/validator.js`)

All incoming API payloads and ETL records are validated with **Joi** schemas:
- Enforces valid categories (`Electronics`, `Cards & IDs`, `Bags & Wallets`, `Books & Stationery`, `Personal Accessories`, `Keys`, `Clothing`, `Other`), `item_type` (`LOST` / `FOUND`), `item_status` (`OPEN` / `CLAIMED` / `RETURNED` / `CLOSED`), ISO dates (`YYYY-MM-DD`), and positive integer foreign keys.
- Increments Prometheus counter `dataops_validation_errors_total{entity, rule}` on every rejection.

## 2. Automated Data Quality Checks (`backend/dataops/qualityChecker.js`)

Run via `GET /api/dataops/quality-report` or `npm run dataops:quality`:
- **Missing Values**: Empty titles, categories, descriptions, student emails, or claim descriptions.
- **Invalid Records**: Invalid email formats, out-of-range `year_of_study`, invalid dates/enums, broken foreign keys, and low-entropy/gibberish titles (e.g., repeated characters or consonant-only tokens).
- **Duplicates**: Duplicate student emails, duplicate item reports (`title + item_type + report_date`), and duplicate claims per `(item_id, student_id)`.
- **State Consistency**: Approved claims linked to still-`OPEN` items, or reviewed claims missing `reviewed_by`.
- **Outputs**: Persists metrics to `DataQualityReport`, updates Prometheus `dataops_quality_score`, and writes `reports/data-quality-latest.json` and `reports/data-quality-latest.md` in CLI mode.

## 3. ETVL Data Processing Pipeline (`backend/dataops/etlPipeline.js`)

Run via `POST /api/dataops/pipeline/run` or `npm run dataops:etl` (default input: `data/incoming/campus_feed.json`):
1. **Extract**: Reads batch records from JSON feed or API request body.
2. **Transform**: Trims/collapses whitespace, maps category aliases (e.g., `electronics` -> `Electronics`), uppercases enums, normalizes dates, and computes SHA-256 record checksums.
3. **Validate**: Validates via `etlItemSchema`, resolves `student_email` / `location_name` foreign keys, and deduplicates against existing items.
4. **Load**: Inserts valid records inside a transaction; routes invalid or duplicate records to `QuarantineRecord` with rejection reasons.

## 4. Database Migrations, Lineage, Audit & Backups

- **Migrations (`database/migrations/`, `backend/dataops/migrator.js`)**: Version-controlled, checksum-verified migrations tracked in `schema_migrations` (`001_initial_schema.js`, `002_dataops_audit_lineage.js`, `003_seed_baseline_data.js`).
- **Audit & Lineage (`backend/dataops/lineageLogger.js`)**: Logs mutations (`CREATE`, `UPDATE`, `DELETE`, `REVIEW`, `ETL_LOAD`) to `AuditLog` and transformation history to `DataLineage`.
- **Backup & Recovery (`scripts/backup.js`, `scripts/restore.js`)**: Creates timestamped backups with `manifest.json` SHA-256 checksums, enforces retention (`BACKUP_RETENTION_COUNT`), and verifies checksums before transactional restore (`--confirm` required).
