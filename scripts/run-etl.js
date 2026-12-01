const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const db = require('../backend/db');
const { runMigrations } = require('../backend/dataops/migrator');
const { runEtlPipeline } = require('../backend/dataops/etlPipeline');

async function main() {
    const sourcePath = process.argv[2];
    try {
        await runMigrations(db);
        const summary = await runEtlPipeline(db, {
            ...(sourcePath ? { sourcePath: path.resolve(sourcePath) } : {}),
            writeReportFiles: true,
        });
        console.log(JSON.stringify({ success: true, summary }, null, 2));
    } catch (err) {
        console.error('ETL pipeline failed:', err.message);
        process.exitCode = 1;
    } finally {
        await db.closePool();
    }
}

main();
