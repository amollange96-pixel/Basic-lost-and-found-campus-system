const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const db = require('../backend/db');
const { runMigrations } = require('../backend/dataops/migrator');

const BACKUP_DIR = path.resolve(process.env.BACKUP_DIR || path.join(__dirname, '..', 'backups'));

function resolveBackupDir(inputArg) {
    if (inputArg) {
        return path.resolve(inputArg);
    }
    if (!fs.existsSync(BACKUP_DIR)) {
        throw new Error(`Backups directory does not exist: ${BACKUP_DIR}`);
    }
    const candidates = fs
        .readdirSync(BACKUP_DIR, { withFileTypes: true })
        .filter((d) => d.isDirectory() && d.name.startsWith('backup-'))
        .map((d) => d.name)
        .sort();

    if (candidates.length === 0) {
        throw new Error('No backups found to restore');
    }
    return path.join(BACKUP_DIR, candidates[candidates.length - 1]);
}

function verifyManifest(backupPath) {
    const manifestPath = path.join(backupPath, 'manifest.json');
    if (!fs.existsSync(manifestPath)) {
        throw new Error(`Missing manifest.json in ${backupPath}`);
    }
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

    for (const artifact of manifest.artifacts || []) {
        const artifactPath = path.join(backupPath, artifact.file);
        if (!fs.existsSync(artifactPath)) {
            throw new Error(`Missing backup artifact: ${artifact.file}`);
        }
        const buf = fs.readFileSync(artifactPath);
        const actualHash = crypto.createHash('sha256').update(buf).digest('hex');
        if (actualHash !== artifact.sha256) {
            throw new Error(`Checksum mismatch for ${artifact.file}`);
        }
    }
    return manifest;
}

async function restoreBackup(backupDirArg) {
    const backupPath = resolveBackupDir(backupDirArg);
    const manifest = verifyManifest(backupPath);
    const snapshotPath = path.join(backupPath, 'snapshot.json');
    const snapshot = JSON.parse(fs.readFileSync(snapshotPath, 'utf8'));

    await runMigrations(db);

    const insertOrder = [
        'Student',
        'Location',
        'Admin',
        'Item',
        'Claim',
        'AuditLog',
        'DataLineage',
        'DataQualityReport',
        'QuarantineRecord',
    ];
    const deleteOrder = [...insertOrder].reverse();

    const conn = await db.getConnection();
    try {
        await conn.beginTransaction();
        for (const table of deleteOrder) {
            if (snapshot.tables[table]) {
                await conn.query(`DELETE FROM ${table}`);
            }
        }
        for (const table of insertOrder) {
            const rows = snapshot.tables[table] || [];
            for (const row of rows) {
                const cols = Object.keys(row);
                if (cols.length === 0) continue;
                const placeholders = cols.map(() => '?').join(', ');
                const values = cols.map((c) => row[c]);
                await conn.query(
                    `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${placeholders})`,
                    values
                );
            }
        }
        await conn.commit();
    } catch (err) {
        await conn.rollback();
        throw err;
    } finally {
        conn.release();
    }

    return {
        restoredFrom: backupPath,
        backupName: manifest.backupName,
        rowCounts: manifest.rowCounts,
    };
}

async function main() {
    const argPath = process.argv[2];
    const confirmFlag = process.argv.includes('--confirm');
    if (!confirmFlag) {
        console.error(
            'Refusing destructive restore without --confirm flag. Usage: node scripts/restore.js [backupDir] --confirm'
        );
        process.exitCode = 1;
        await db.closePool();
        return;
    }

    try {
        const result = await restoreBackup(argPath);
        console.log(JSON.stringify({ success: true, ...result }, null, 2));
    } catch (err) {
        console.error('Restore failed:', err.message);
        process.exitCode = 1;
    } finally {
        await db.closePool();
    }
}

if (require.main === module) {
    main();
}

module.exports = { restoreBackup, verifyManifest };
