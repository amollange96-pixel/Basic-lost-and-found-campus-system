const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { logger } = require('../utils/logger');

const MIGRATIONS_DIR = path.join(__dirname, '..', '..', 'database', 'migrations');

async function ensureMigrationsTable(db) {
    const dialect = db.getDialect();
    if (dialect === 'sqlite') {
        await db.execRaw(`
            CREATE TABLE IF NOT EXISTS schema_migrations (
                version TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                checksum TEXT NOT NULL,
                applied_at TEXT NOT NULL DEFAULT (datetime('now'))
            );
        `);
        return;
    }

    await db.execRaw(`
        CREATE TABLE IF NOT EXISTS schema_migrations (
            version VARCHAR(32) PRIMARY KEY,
            name VARCHAR(150) NOT NULL,
            checksum VARCHAR(64) NOT NULL,
            applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
    `);
}

function loadMigrationFiles() {
    if (!fs.existsSync(MIGRATIONS_DIR)) {
        return [];
    }
    return fs
        .readdirSync(MIGRATIONS_DIR)
        .filter((file) => file.endsWith('.js'))
        .sort()
        .map((file) => {
            const fullPath = path.join(MIGRATIONS_DIR, file);
            const raw = fs.readFileSync(fullPath, 'utf8');
            const checksum = crypto.createHash('sha256').update(raw).digest('hex');
            const mod = require(fullPath);
            return {
                file,
                checksum,
                ...mod,
            };
        });
}

async function getAppliedVersions(db) {
    await ensureMigrationsTable(db);
    const [rows] = await db.query(
        'SELECT version, name, checksum, applied_at FROM schema_migrations ORDER BY version ASC'
    );
    return rows;
}

async function runMigrations(db) {
    const migrations = loadMigrationFiles();
    const applied = await getAppliedVersions(db);
    const appliedSet = new Set(applied.map((r) => String(r.version)));
    const executed = [];

    for (const migration of migrations) {
        if (appliedSet.has(String(migration.version))) {
            continue;
        }
        logger.info('Applying database migration', {
            version: migration.version,
            name: migration.name,
            dialect: db.getDialect(),
        });
        await migration.up(db);
        await db.query('INSERT INTO schema_migrations (version, name, checksum) VALUES (?, ?, ?)', [
            migration.version,
            migration.name,
            migration.checksum,
        ]);
        executed.push({ version: migration.version, name: migration.name });
    }

    return {
        dialect: db.getDialect(),
        appliedCount: executed.length,
        executed,
        totalApplied: applied.length + executed.length,
    };
}

async function getMigrationStatus(db) {
    const migrations = loadMigrationFiles();
    const applied = await getAppliedVersions(db);
    const appliedMap = new Map(applied.map((r) => [String(r.version), r]));

    return migrations.map((m) => {
        const record = appliedMap.get(String(m.version));
        return {
            version: m.version,
            name: m.name,
            status: record ? 'APPLIED' : 'PENDING',
            appliedAt: record ? record.applied_at : null,
            checksumMatch: record ? record.checksum === m.checksum : null,
        };
    });
}

async function rollbackLastMigration(db) {
    const migrations = loadMigrationFiles();
    const applied = await getAppliedVersions(db);
    if (applied.length === 0) {
        return { rolledBack: null };
    }
    const lastApplied = applied[applied.length - 1];
    const mod = migrations.find((m) => String(m.version) === String(lastApplied.version));
    if (mod && typeof mod.down === 'function') {
        await mod.down(db);
    }
    await db.query('DELETE FROM schema_migrations WHERE version = ?', [lastApplied.version]);
    return { rolledBack: lastApplied.version, name: lastApplied.name };
}

module.exports = {
    runMigrations,
    getMigrationStatus,
    rollbackLastMigration,
};
