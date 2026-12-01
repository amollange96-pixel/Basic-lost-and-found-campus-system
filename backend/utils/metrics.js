const client = require('prom-client');

const register = new client.Registry();

register.setDefaultLabels({
    app: 'campus-lost-found',
});

client.collectDefaultMetrics({
    register,
    prefix: 'campus_nodejs_',
});

const httpRequestsTotal = new client.Counter({
    name: 'http_requests_total',
    help: 'Total number of HTTP requests',
    labelNames: ['method', 'route', 'status_code'],
    registers: [register],
});

const httpRequestDurationSeconds = new client.Histogram({
    name: 'http_request_duration_seconds',
    help: 'HTTP request latency in seconds',
    labelNames: ['method', 'route', 'status_code'],
    buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
    registers: [register],
});

const httpErrorsTotal = new client.Counter({
    name: 'http_errors_total',
    help: 'Total number of HTTP error responses (4xx and 5xx)',
    labelNames: ['method', 'route', 'status_code'],
    registers: [register],
});

const httpActiveRequests = new client.Gauge({
    name: 'http_active_requests',
    help: 'Number of currently active HTTP requests',
    registers: [register],
});

const dbQueryDurationSeconds = new client.Histogram({
    name: 'db_query_duration_seconds',
    help: 'Database query execution duration in seconds',
    labelNames: ['operation', 'dialect'],
    buckets: [0.001, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1],
    registers: [register],
});

const dbHealthStatus = new client.Gauge({
    name: 'db_health_status',
    help: 'Database connectivity health status (1 = healthy, 0 = unhealthy)',
    registers: [register],
});

const campusItemsTotal = new client.Gauge({
    name: 'campus_items_total',
    help: 'Current number of items by type and status',
    labelNames: ['item_type', 'item_status'],
    registers: [register],
});

const campusClaimsTotal = new client.Gauge({
    name: 'campus_claims_total',
    help: 'Current number of claims by status',
    labelNames: ['claim_status'],
    registers: [register],
});

const dataopsValidationErrorsTotal = new client.Counter({
    name: 'dataops_validation_errors_total',
    help: 'Total DataOps validation errors encountered',
    labelNames: ['entity', 'rule'],
    registers: [register],
});

const dataopsQualityScore = new client.Gauge({
    name: 'dataops_quality_score',
    help: 'Latest computed DataOps data quality score (0-100)',
    registers: [register],
});

const dataopsPipelineRunsTotal = new client.Counter({
    name: 'dataops_pipeline_runs_total',
    help: 'Total number of DataOps ETVL pipeline runs',
    labelNames: ['pipeline', 'status'],
    registers: [register],
});

/**
 * Normalize route label to avoid high-cardinality Prometheus series.
 */
function resolveRouteLabel(req) {
    if (req.route && req.route.path) {
        return `${req.baseUrl || ''}${req.route.path}`;
    }
    if (req.path.startsWith('/api/')) {
        return req.path.replace(/\/\d+/g, '/:id');
    }
    return 'static_or_frontend';
}

/**
 * Express middleware to collect request duration, throughput, and error metrics.
 */
function metricsMiddleware(req, res, next) {
    if (req.path === '/metrics') {
        return next();
    }

    const startNs = process.hrtime.bigint();
    httpActiveRequests.inc();

    res.on('finish', () => {
        httpActiveRequests.dec();
        const durationSeconds = Number(process.hrtime.bigint() - startNs) / 1e9;
        const route = resolveRouteLabel(req);
        const statusCode = String(res.statusCode);

        httpRequestsTotal.inc({ method: req.method, route, status_code: statusCode });
        httpRequestDurationSeconds.observe(
            { method: req.method, route, status_code: statusCode },
            durationSeconds
        );

        if (res.statusCode >= 400) {
            httpErrorsTotal.inc({ method: req.method, route, status_code: statusCode });
        }
    });

    return next();
}

/**
 * Refresh database business gauges and DB health status for /metrics scrapes.
 */
async function refreshBusinessMetrics(db) {
    try {
        const health = await db.testConnection();
        dbHealthStatus.set(health.ok ? 1 : 0);
        if (!health.ok) return;

        const [itemRows] = await db.query(
            'SELECT item_type, item_status, COUNT(*) AS cnt FROM Item GROUP BY item_type, item_status'
        );
        campusItemsTotal.reset();
        for (const row of itemRows) {
            campusItemsTotal.set({ item_type: row.item_type, item_status: row.item_status }, Number(row.cnt));
        }

        const [claimRows] = await db.query(
            'SELECT claim_status, COUNT(*) AS cnt FROM Claim GROUP BY claim_status'
        );
        campusClaimsTotal.reset();
        for (const row of claimRows) {
            campusClaimsTotal.set({ claim_status: row.claim_status }, Number(row.cnt));
        }
    } catch {
        dbHealthStatus.set(0);
    }
}

module.exports = {
    register,
    metricsMiddleware,
    refreshBusinessMetrics,
    dbQueryDurationSeconds,
    dbHealthStatus,
    dataopsValidationErrorsTotal,
    dataopsQualityScore,
    dataopsPipelineRunsTotal,
};
