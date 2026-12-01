# Monitoring, Logging & Production Deployment

## 1. Winston Application Logging (`backend/utils/logger.js`)

- Structured JSON logging in production and colorized console logs in development.
- Rotating file transports: `logs/combined.log` and `logs/error.log`.
- Request middleware logs HTTP method, URL, status code, response duration (ms), and client IP.

## 2. Prometheus & Grafana Monitoring

- **App Metrics (`GET /metrics`)**:
  - `http_requests_total`, `http_request_duration_seconds`, `http_errors_total`, `http_active_requests`
  - `db_query_duration_seconds`, `db_health_status`
  - `campus_items_total`, `campus_claims_total`
  - `dataops_quality_score`, `dataops_validation_errors_total`, `dataops_pipeline_runs_total`
  - `campus_nodejs_*` default Node.js runtime metrics
- **Health Endpoint (`GET /api/health`)**: Returns HTTP `200` (`Online`) or `503` (`Degraded`) with DB connectivity, latency, uptime, memory RSS, and applied migration count.
- **Prometheus (`monitoring/prometheus/prometheus.yml`, `alert_rules.yml`)**: Scrapes `app:5000/metrics` every 15s and evaluates alerts (`ApplicationDown`, `DatabaseUnhealthy`, `HighHttpErrorRate`, `HighApiLatencyP95`, `LowDataQualityScore`).
- **Grafana (`monitoring/grafana/`)**: Auto-provisions Prometheus datasource and loads `Smart Campus Lost & Found - Observability & DataOps` dashboard automatically on startup.

## 3. Docker & Production Deployment

### Local Full Stack
```bash
cp .env.example .env
docker-compose up -d --build
docker-compose ps
```

### Production Deployment
```bash
# 1. Configure production secrets in .env (strong DB passwords & GF_SECURITY_ADMIN_PASSWORD)
cp .env.example .env

# 2. Launch with production resource limits, security options, and log rotation
docker-compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build

# 3. Verify service health
curl http://localhost:5000/api/health
curl http://localhost:5000/metrics
```

### Graceful Shutdown & Persistence
- Named Docker volumes (`mysql_data`, `app_logs`, `app_backups`, `app_reports`, `prometheus_data`, `grafana_data`) ensure data survives container restarts.
- `backend/server.js` handles `SIGINT` and `SIGTERM` to drain HTTP connections and close database pools cleanly.
