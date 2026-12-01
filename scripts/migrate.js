const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const db = require('../backend/db');
const { runMigrations, getMigrationStatus, rollbackLastMigration } = require('../backend/dataops/migrator');

async function main() {
    const command = process.argv[2] || 'up';

    try {
        if (command === 'up') {
            const result = await runMigrations(db);
            console.log(JSON.stringify({ success: true, ...result }, null, 2));
        } else if (command === 'status') {
            const status = await getMigrationStatus(db);
            console.log(
                JSON.stringify({ success: true, dialect: db.getDialect(), migrations: status }, null, 2)
            );
        } else if (command === 'down') {
            const result = await rollbackLastMigration(db);
            console.log(JSON.stringify({ success: true, ...result }, null, 2));
        } else {
            console.error(`Unknown migrate command: ${command}. Use 'up', 'status', or 'down'.`);
            process.exitCode = 1;
        }
    } catch (err) {
        console.error('Migration failed:', err.message);
        process.exitCode = 1;
    } finally {
        await db.closePool();
    }
}

main();
