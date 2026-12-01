const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const db = require('../backend/db');
const { runMigrations } = require('../backend/dataops/migrator');
const { runQualityCheck } = require('../backend/dataops/qualityChecker');

async function main() {
    try {
        await runMigrations(db);
        const report = await runQualityCheck(db, { persist: true, writeFiles: true });
        console.log(JSON.stringify({ success: true, report }, null, 2));
    } catch (err) {
        console.error('Quality check failed:', err.message);
        process.exitCode = 1;
    } finally {
        await db.closePool();
    }
}

main();
