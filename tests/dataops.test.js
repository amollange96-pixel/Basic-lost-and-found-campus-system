const fs = require('fs');
const os = require('os');
const path = require('path');
const request = require('supertest');

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'campus-dataops-test-'));
const testBackupDir = path.join(tempDir, 'backups');
process.env.NODE_ENV = 'test';
process.env.DB_CLIENT = 'sqlite';
process.env.SQLITE_DB_PATH = path.join(tempDir, 'test_dataops.sqlite3');
process.env.BACKUP_DIR = testBackupDir;

const app = require('../backend/app');
const db = require('../backend/db');
const { runMigrations, getMigrationStatus } = require('../backend/dataops/migrator');
const { runQualityCheck } = require('../backend/dataops/qualityChecker');
const { runEtlPipeline, transformRecord } = require('../backend/dataops/etlPipeline');
const { createBackup } = require('../scripts/backup');
const { restoreBackup } = require('../scripts/restore');

describe('DataOps Pipeline, Quality Checks, Migrations & Backups', () => {
    beforeAll(async () => {
        await runMigrations(db);
    });

    afterAll(async () => {
        await db.closePool();
        fs.rmSync(tempDir, { recursive: true, force: true });
    });

    test('Migrations are idempotent and tracked in schema_migrations', async () => {
        const secondRun = await runMigrations(db);
        expect(secondRun.appliedCount).toBe(0);

        const status = await getMigrationStatus(db);
        expect(status.length).toBeGreaterThanOrEqual(3);
        status.forEach((m) => {
            expect(m.status).toBe('APPLIED');
            expect(m.checksumMatch).toBe(true);
        });
    });

    test('transformRecord normalizes whitespace, category aliases, type casing, and dates', () => {
        const { transformed, steps, checksum } = transformRecord({
            title: '  Blue   Jacket  ',
            description: '  Left in hall  ',
            category: 'clothes',
            item_type: 'found',
            report_date: '2026-11-15',
            student_id: 1,
            location_id: 1,
        });
        expect(transformed.title).toBe('Blue Jacket');
        expect(transformed.category).toBe('Clothing');
        expect(transformed.item_type).toBe('FOUND');
        expect(steps).toContain('standardize_category');
        expect(checksum).toHaveLength(64);
    });

    test('ETVL pipeline loads valid normalized records, skips duplicates, and quarantines invalid ones', async () => {
        const batch = [
            {
                title: '  Kindle   Paperwhite  ',
                description: 'Black e-reader in fabric sleeve',
                category: 'electronics',
                item_type: 'found',
                report_date: '2026-11-20',
                student_email: 'diya.patel@campus.edu',
                location_name: 'Central Library Reading Hall',
            },
            {
                title: 'Kindle Paperwhite',
                description: 'Duplicate entry in same batch',
                category: 'Electronics',
                item_type: 'FOUND',
                report_date: '2026-11-20',
                student_id: 2,
                location_id: 1,
            },
            {
                title: 'Z',
                category: 'Bogus',
                item_type: 'LOST',
                report_date: 'invalid',
                student_id: 999,
                location_id: 1,
            },
        ];

        const res = await request(app).post('/api/dataops/pipeline/run').send({ records: batch });
        expect(res.status).toBe(200);
        expect(res.body.success).toBe(true);
        expect(res.body.summary.extractedCount).toBe(3);
        expect(res.body.summary.loadedCount).toBe(1);
        expect(res.body.summary.duplicateSkippedCount).toBe(1);
        expect(res.body.summary.quarantinedCount).toBe(2);

        const lineageRes = await request(app).get('/api/dataops/lineage');
        expect(lineageRes.status).toBe(200);
        expect(lineageRes.body.count).toBeGreaterThanOrEqual(3);

        const quarantineRes = await request(app).get('/api/dataops/quarantine');
        expect(quarantineRes.status).toBe(200);
        expect(quarantineRes.body.count).toBeGreaterThanOrEqual(2);
    });

    test('Data quality checker detects injected low-quality & duplicate records', async () => {
        await db.query(
            `INSERT INTO Item (title, description, category, item_type, item_status, report_date, student_id, location_id)
             VALUES (?, ?, ?, ?, 'OPEN', ?, ?, ?)`,
            ['fgdggb', '', 'Electronics', 'LOST', '2026-11-17', 1, 1]
        );
        await db.query(
            `INSERT INTO Item (title, description, category, item_type, item_status, report_date, student_id, location_id)
             VALUES (?, ?, ?, ?, 'OPEN', ?, ?, ?)`,
            ['fgdggb', '', 'Electronics', 'LOST', '2026-11-17', 2, 1]
        );

        const report = await runQualityCheck(db, { persist: true });
        expect(report.statistics.duplicateRecords).toBeGreaterThanOrEqual(1);
        expect(report.statistics.invalidRecords).toBeGreaterThanOrEqual(1);
        expect(report.statistics.missingFieldRecords).toBeGreaterThanOrEqual(1);
        expect(report.statistics.qualityScore).toBeLessThan(100);

        const apiRes = await request(app).get('/api/dataops/quality-report');
        expect(apiRes.status).toBe(200);
        expect(apiRes.body.report.statistics.totalRecords).toBe(report.statistics.totalRecords);
    });

    test('Backup and Restore preserve and recover database records with SHA-256 verification', async () => {
        const { targetDir, manifest } = await createBackup();
        expect(manifest.rowCounts.Item).toBeGreaterThan(0);

        const [beforeRows] = await db.query('SELECT COUNT(*) AS cnt FROM Item');
        const beforeCount = Number(beforeRows[0].cnt);

        // Simulate accidental data deletion
        await db.query('DELETE FROM Claim');
        await db.query('DELETE FROM Item');
        const [emptyRows] = await db.query('SELECT COUNT(*) AS cnt FROM Item');
        expect(Number(emptyRows[0].cnt)).toBe(0);

        // Restore from verified backup
        const restoreResult = await restoreBackup(targetDir);
        expect(restoreResult.backupName).toBe(manifest.backupName);

        const [afterRows] = await db.query('SELECT COUNT(*) AS cnt FROM Item');
        expect(Number(afterRows[0].cnt)).toBe(beforeCount);
    });

    test('Default ETL feed file executes cleanly', async () => {
        const summary = await runEtlPipeline(db);
        expect(summary.extractedCount).toBe(3);
        expect(summary.loadedCount).toBe(2);
        expect(summary.quarantinedCount).toBe(1);
    });
});
