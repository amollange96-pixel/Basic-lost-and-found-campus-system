const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const app = require('./app');
const db = require('./db');
const { runMigrations } = require('./dataops/migrator');
const { runQualityCheck } = require('./dataops/qualityChecker');
const { logger } = require('./utils/logger');

const PORT = parseInt(process.env.PORT, 10) || 5000;

async function bootstrap() {
    const dbCheck = await db.testConnection();
    if (!dbCheck.ok) {
        logger.warn('Database not yet reachable at startup; retrying migrations on next check', {
            dialect: dbCheck.dialect,
            error: dbCheck.error,
        });
    } else if (process.env.AUTO_MIGRATE !== 'false') {
        try {
            const result = await runMigrations(db);
            logger.info('Database migrations verified', result);
            await runQualityCheck(db, { persist: true, writeFiles: false });
        } catch (err) {
            logger.error('Startup migration or quality check failed', { error: err.message });
        }
    }

    const server = app.listen(PORT, () => {
        logger.info('Campus Lost & Found server started', {
            port: PORT,
            url: `http://localhost:${PORT}`,
            dialect: db.getDialect(),
            environment: process.env.NODE_ENV || 'development',
        });
        if (process.env.NODE_ENV !== 'test') {
            console.log('====================================================');
            console.log(`Campus Lost & Found Backend Online`);
            console.log(`Local App / API:  http://localhost:${PORT}`);
            console.log(`Health Check:     http://localhost:${PORT}/api/health`);
            console.log(`Metrics:          http://localhost:${PORT}/metrics`);
            console.log(
                `GitHub Pages UI:  https://amollange96-pixel.github.io/Basic-lost-and-found-campus-system/`
            );
            console.log('====================================================');
        }
    });

    const shutdown = async (signal) => {
        logger.info(`Received ${signal}, shutting down gracefully...`);
        server.close(async () => {
            await db.closePool();
            logger.info('HTTP server and database pool closed cleanly');
            process.exit(0);
        });
        setTimeout(() => {
            logger.error('Forced shutdown after timeout');
            process.exit(1);
        }, 10000).unref();
    };

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap();
