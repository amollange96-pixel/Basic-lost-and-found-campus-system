const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const db = require('./db');
const itemsRouter = require('./routes/items');
const claimsRouter = require('./routes/claims');
const dashboardRouter = require('./routes/dashboard');
const dataopsRouter = require('./routes/dataops');
const { requestLoggerMiddleware, logger } = require('./utils/logger');
const { register, metricsMiddleware, refreshBusinessMetrics } = require('./utils/metrics');
const { getMigrationStatus } = require('./dataops/migrator');

const app = express();

// Security & Performance Middleware (CSP disabled to preserve inline scripts/handlers in existing frontend)
app.use(
    helmet({
        contentSecurityPolicy: false,
        crossOriginEmbedderPolicy: false,
        crossOriginResourcePolicy: false,
    })
);
app.use(compression());
app.use((req, res, next) => {
    if (req.headers['access-control-request-private-network']) {
        res.setHeader('Access-Control-Allow-Private-Network', 'true');
    }
    next();
});
app.use(
    cors({
        origin: true,
        methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'Authorization'],
    })
);
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

// Observability Middleware
app.use(metricsMiddleware);
app.use(requestLoggerMiddleware);

// Serve frontend static files without altering existing UI
app.use(express.static(path.join(__dirname, '..', 'frontend')));

// Prometheus Metrics Endpoint
app.get('/metrics', async (req, res) => {
    try {
        await refreshBusinessMetrics(db);
        res.set('Content-Type', register.contentType);
        res.end(await register.metrics());
    } catch (error) {
        logger.error('Error collecting Prometheus metrics', { error: error.message });
        res.status(500).end(error.message);
    }
});

// Detailed Health & Readiness Check Endpoint
app.get('/api/health', async (req, res) => {
    const dbStatus = await db.testConnection();
    let migrations = [];
    if (dbStatus.ok) {
        try {
            migrations = await getMigrationStatus(db);
        } catch {
            migrations = [];
        }
    }

    const statusCode = dbStatus.ok ? 200 : 503;
    res.status(statusCode).json({
        success: dbStatus.ok,
        status: dbStatus.ok ? 'Online' : 'Degraded',
        uptimeSeconds: Number(process.uptime().toFixed(2)),
        environment: process.env.NODE_ENV || 'development',
        database: dbStatus,
        migrationsApplied: migrations.filter((m) => m.status === 'APPLIED').length,
        memoryUsageMb: Number((process.memoryUsage().rss / (1024 * 1024)).toFixed(2)),
        timestamp: new Date().toISOString(),
    });
});

// API Routes
app.use('/api/items', itemsRouter);
app.use('/api/claims', claimsRouter);
app.use('/api/dashboard', dashboardRouter);
app.use('/api/dataops', dataopsRouter);

// Explicit JSON 404 for unknown API routes (prevents serving HTML for bad /api/* calls)
app.use('/api', (req, res) => {
    res.status(404).json({
        success: false,
        message: `API endpoint not found: ${req.method} ${req.originalUrl}`,
    });
});

// Fallback for SPA routing to frontend index
app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, '..', 'frontend', 'index.html'));
});

// Centralized Error Handler
app.use((err, req, res, _next) => {
    logger.error('Unhandled Express error', {
        method: req.method,
        path: req.originalUrl,
        error: err.message,
        stack: err.stack,
    });
    res.status(err.status || 500).json({
        success: false,
        message: err.message || 'Internal server error',
    });
});

module.exports = app;
