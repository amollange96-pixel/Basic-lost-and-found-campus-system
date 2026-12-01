const express = require('express');
const router = express.Router();
const db = require('../db');
const { runQualityCheck } = require('../dataops/qualityChecker');
const { runEtlPipeline } = require('../dataops/etlPipeline');
const { getMigrationStatus } = require('../dataops/migrator');
const { logger } = require('../utils/logger');

// GET /api/dataops/quality-report - Run or retrieve data quality statistics
router.get('/quality-report', async (req, res) => {
    try {
        const persist = req.query.persist !== 'false';
        const report = await runQualityCheck(db, { persist, writeFiles: false });
        res.json({ success: true, report });
    } catch (error) {
        logger.error('Failed to generate data quality report', { error: error.message });
        res.status(500).json({
            success: false,
            message: 'Error generating quality report',
            error: error.message,
        });
    }
});

// POST /api/dataops/pipeline/run - Execute Extract-Transform-Validate-Load pipeline
router.post('/pipeline/run', async (req, res) => {
    try {
        const options = {};
        if (req.body && Array.isArray(req.body.records)) {
            options.records = req.body.records;
        }
        const summary = await runEtlPipeline(db, options);
        res.json({ success: true, summary });
    } catch (error) {
        logger.error('Failed to run DataOps ETVL pipeline', { error: error.message });
        res.status(500).json({ success: false, message: 'Pipeline execution failed', error: error.message });
    }
});

// GET /api/dataops/lineage - Retrieve recent data lineage records
router.get('/lineage', async (req, res) => {
    try {
        const limit = Math.min(parseInt(req.query.limit, 10) || 50, 200);
        const [rows] = await db.query('SELECT * FROM DataLineage ORDER BY lineage_id DESC LIMIT ?', [limit]);
        res.json({ success: true, count: rows.length, data: rows });
    } catch (error) {
        logger.error('Failed to fetch data lineage', { error: error.message });
        res.status(500).json({
            success: false,
            message: 'Error fetching data lineage',
            error: error.message,
        });
    }
});

// GET /api/dataops/audit-logs - Retrieve recent audit log records
router.get('/audit-logs', async (req, res) => {
    try {
        const limit = Math.min(parseInt(req.query.limit, 10) || 50, 200);
        const [rows] = await db.query('SELECT * FROM AuditLog ORDER BY audit_id DESC LIMIT ?', [limit]);
        res.json({ success: true, count: rows.length, data: rows });
    } catch (error) {
        logger.error('Failed to fetch audit logs', { error: error.message });
        res.status(500).json({ success: false, message: 'Error fetching audit logs', error: error.message });
    }
});

// GET /api/dataops/quarantine - Retrieve quarantined invalid/duplicate records
router.get('/quarantine', async (req, res) => {
    try {
        const limit = Math.min(parseInt(req.query.limit, 10) || 50, 200);
        const [rows] = await db.query('SELECT * FROM QuarantineRecord ORDER BY quarantine_id DESC LIMIT ?', [
            limit,
        ]);
        res.json({ success: true, count: rows.length, data: rows });
    } catch (error) {
        logger.error('Failed to fetch quarantined records', { error: error.message });
        res.status(500).json({
            success: false,
            message: 'Error fetching quarantined records',
            error: error.message,
        });
    }
});

// GET /api/dataops/migrations - Retrieve schema migration status
router.get('/migrations', async (req, res) => {
    try {
        const migrations = await getMigrationStatus(db);
        res.json({ success: true, dialect: db.getDialect(), migrations });
    } catch (error) {
        logger.error('Failed to fetch migration status', { error: error.message });
        res.status(500).json({
            success: false,
            message: 'Error fetching migration status',
            error: error.message,
        });
    }
});

module.exports = router;
