const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const db = require('../backend/db');

const BACKUP_DIR = path.resolve(process.env.BACKUP_DIR || path.join(__dirname, '..', 'backups'));
const RETENTION_COUNT = parseInt(process.env.BACKUP_RETENTION_COUNT, 10) || 10;

const TABLES_IN_ORDER = [
    'Student',
    'Location',
    'Admin',
    'Item',
    'Claim',
    'AuditLog',
    'DataLineage',
    'DataQualityReport',
    'QuarantineRecord',
    'schema_migrations',
];

function sha256(bufferOrString) {
    return crypto.createHash('sha256').update(bufferOrString).digest('hex');
}

async function createBackup() {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const dialect = db.getDialect();
    const backupName = `backup-${dialect}-${timestamp}`;
    const targetDir = path.join(BACKUP_DIR, backupName);
    fs.mkdirSync(targetDir, { recursive: true });

    const snapshot = {
        createdAt: new Date().toISOString(),
        dialect,
        tables: {},
        rowCounts: {},
    };

    for (const table of TABLES_IN_ORDER) {
        try {
            const [rows] = await db.query(`SELECT * FROM ${table}`);
            snapshot.tables[table] = rows;
            snapshot.rowCounts[table] = rows.length;
        } catch {
            // Optional table might not exist yet
        }
    }

    const jsonPath = path.join(targetDir, 'snapshot.json');
    const jsonPayload = JSON.stringify(snapshot, null, 2);
    fs.writeFileSync(jsonPath, jsonPayload, 'utf8');

    const artifacts = [
        {
            file: 'snapshot.json',
            sha256: sha256(jsonPayload),
            bytes: Buffer.byteLength(jsonPayload, 'utf8'),
        },
    ];

    if (dialect === 'sqlite') {
        const sqlitePath =
            process.env.SQLITE_DB_PATH || path.join(__dirname, '..', 'database', 'campus_lost_found.sqlite3');
        if (fs.existsSync(sqlitePath)) {
            const sqliteCopyPath = path.join(targetDir, 'campus_lost_found.sqlite3');
            fs.copyFileSync(sqlitePath, sqliteCopyPath);
            const buf = fs.readFileSync(sqliteCopyPath);
            artifacts.push({
                file: 'campus_lost_found.sqlite3',
                sha256: sha256(buf),
                bytes: buf.length,
            });
        }
    }

    const manifest = {
        backupName,
        createdAt: snapshot.createdAt,
        dialect,
        rowCounts: snapshot.rowCounts,
        artifacts,
    };
    fs.writeFileSync(path.join(targetDir, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');

    enforceRetention();
    return { targetDir, manifest };
}

function enforceRetention() {
    const entries = fs
        .readdirSync(BACKUP_DIR, { withFileTypes: true })
        .filter((d) => d.isDirectory() && d.name.startsWith('backup-'))
        .map((d) => d.name)
        .sort();

    while (entries.length > RETENTION_COUNT) {
        const oldest = entries.shift();
        fs.rmSync(path.join(BACKUP_DIR, oldest), { recursive: true, force: true });
    }
}

async function main() {
    try {
        const result = await createBackup();
        console.log(JSON.stringify({ success: true, ...result }, null, 2));
    } catch (err) {
        console.error('Backup failed:', err.message);
        process.exitCode = 1;
    } finally {
        await db.closePool();
    }
}

if (require.main === module) {
    main();
}

module.exports = { createBackup };
