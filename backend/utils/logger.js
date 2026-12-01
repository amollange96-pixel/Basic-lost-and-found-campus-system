const fs = require('fs');
const path = require('path');
const { createLogger, format, transports } = require('winston');

const isTest = process.env.NODE_ENV === 'test';
const logLevel = process.env.LOG_LEVEL || (isTest ? 'error' : 'info');
const logDir = path.resolve(process.env.LOG_DIR || path.join(__dirname, '..', '..', 'logs'));

const loggerTransports = [];

if (!isTest) {
    fs.mkdirSync(logDir, { recursive: true });
    loggerTransports.push(
        new transports.File({
            filename: path.join(logDir, 'error.log'),
            level: 'error',
            maxsize: 5 * 1024 * 1024,
            maxFiles: 5,
        }),
        new transports.File({
            filename: path.join(logDir, 'combined.log'),
            maxsize: 10 * 1024 * 1024,
            maxFiles: 5,
        })
    );
}

loggerTransports.push(
    new transports.Console({
        silent: isTest && process.env.LOG_IN_TESTS !== 'true',
        format:
            process.env.NODE_ENV === 'production'
                ? format.combine(format.timestamp(), format.json())
                : format.combine(
                      format.colorize(),
                      format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
                      format.printf(({ timestamp, level, message, ...meta }) => {
                          const metaKeys = Object.keys(meta).filter((k) => k !== 'service');
                          const metaStr = metaKeys.length ? ` ${JSON.stringify(meta)}` : '';
                          return `[${timestamp}] ${level}: ${message}${metaStr}`;
                      })
                  ),
    })
);

const logger = createLogger({
    level: logLevel,
    defaultMeta: { service: 'campus-lost-found' },
    format: format.combine(format.timestamp(), format.errors({ stack: true }), format.json()),
    transports: loggerTransports,
});

/**
 * Express middleware that logs every HTTP request with latency and status code.
 */
function requestLoggerMiddleware(req, res, next) {
    const startNs = process.hrtime.bigint();
    res.on('finish', () => {
        if (req.path === '/metrics') return;
        const durationMs = Number(process.hrtime.bigint() - startNs) / 1e6;
        const level = res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info';
        logger.log(level, `${req.method} ${req.originalUrl}`, {
            method: req.method,
            path: req.originalUrl,
            statusCode: res.statusCode,
            durationMs: Number(durationMs.toFixed(2)),
            ip: req.ip,
        });
    });
    next();
}

module.exports = {
    logger,
    requestLoggerMiddleware,
};
