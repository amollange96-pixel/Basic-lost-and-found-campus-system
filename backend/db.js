const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const { logger } = require('./utils/logger');
const { dbQueryDurationSeconds } = require('./utils/metrics');

function resolveDialect() {
    if (process.env.DB_CLIENT) {
        return process.env.DB_CLIENT.toLowerCase();
    }
    if (process.env.NODE_ENV === 'test') {
        return 'sqlite';
    }
    return 'mysql';
}

function detectOperation(sql) {
    const trimmed = String(sql).trim().toUpperCase();
    const firstWord = trimmed.split(/\s+/)[0] || 'OTHER';
    return firstWord;
}

/**
 * Translate MySQL-specific query syntax used by existing controllers into SQLite-compatible SQL.
 */
function translateSqlForSqlite(sql) {
    return sql
        .replace(/DATE_FORMAT\(\s*([^,]+?)\s*,\s*'%Y-%m-%d'\s*\)/gi, "strftime('%Y-%m-%d', $1)")
        .replace(/\bCURDATE\(\)/gi, "date('now')")
        .replace(/\bNOW\(\)/gi, "datetime('now')")
        .replace(/\s+FOR\s+UPDATE\b/gi, '');
}

function normalizeSqliteParams(params = []) {
    return params.map((p) => {
        if (p === undefined) return null;
        if (typeof p === 'boolean') return p ? 1 : 0;
        return p;
    });
}

let mysqlPool = null;
let sqliteDb = null;

function getMysqlPool() {
    if (!mysqlPool) {
        mysqlPool = mysql.createPool({
            host: process.env.DB_HOST || 'localhost',
            port: parseInt(process.env.DB_PORT, 10) || 3306,
            user: process.env.DB_USER || 'root',
            password: process.env.DB_PASSWORD || '',
            database: process.env.DB_NAME || 'campus_lost_found',
            allowPublicKeyRetrieval: process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL !== 'false',
            waitForConnections: true,
            connectionLimit: parseInt(process.env.DB_POOL_LIMIT, 10) || 10,
            queueLimit: 0,
        });
    }
    return mysqlPool;
}

function getSqliteDb() {
    if (!sqliteDb) {
        const { DatabaseSync } = require('node:sqlite');
        const dbPath =
            process.env.SQLITE_DB_PATH || path.join(__dirname, '..', 'database', 'campus_lost_found.sqlite3');

        if (dbPath !== ':memory:') {
            fs.mkdirSync(path.dirname(dbPath), { recursive: true });
        }

        sqliteDb = new DatabaseSync(dbPath);
        sqliteDb.exec('PRAGMA foreign_keys = ON;');
        if (dbPath !== ':memory:') {
            sqliteDb.exec('PRAGMA journal_mode = WAL;');
        }
    }
    return sqliteDb;
}

function executeSqliteStatement(dbInstance, sql, params = []) {
    const translated = translateSqlForSqlite(sql);
    const normalizedParams = normalizeSqliteParams(params);
    const op = detectOperation(translated);
    const stmt = dbInstance.prepare(translated);

    if (op === 'SELECT' || op === 'PRAGMA' || op === 'WITH') {
        const rows = stmt.all(...normalizedParams);
        return [rows];
    }

    const result = stmt.run(...normalizedParams);
    return [
        {
            insertId: Number(result.lastInsertRowid || 0),
            affectedRows: Number(result.changes || 0),
        },
    ];
}

async function query(sql, params = []) {
    const dialect = resolveDialect();
    const op = detectOperation(sql);
    const startNs = process.hrtime.bigint();

    try {
        if (dialect === 'sqlite') {
            const dbInstance = getSqliteDb();
            return executeSqliteStatement(dbInstance, sql, params);
        }

        const pool = getMysqlPool();
        const sanitizedParams = params.map((p) => (p === undefined ? null : p));
        return await pool.query(sql, sanitizedParams);
    } finally {
        const durationSec = Number(process.hrtime.bigint() - startNs) / 1e9;
        dbQueryDurationSeconds.observe({ operation: op, dialect }, durationSec);
    }
}

async function execRaw(sql) {
    const dialect = resolveDialect();
    if (dialect === 'sqlite') {
        const dbInstance = getSqliteDb();
        dbInstance.exec(sql);
        return;
    }
    const pool = getMysqlPool();
    const statements = sql
        .split(';')
        .map((s) => s.trim())
        .filter(Boolean);
    for (const stmt of statements) {
        await pool.query(stmt);
    }
}

async function getConnection() {
    const dialect = resolveDialect();

    if (dialect === 'sqlite') {
        const dbInstance = getSqliteDb();
        let inTx = false;
        return {
            async beginTransaction() {
                dbInstance.exec('BEGIN IMMEDIATE;');
                inTx = true;
            },
            async query(sql, params = []) {
                return executeSqliteStatement(dbInstance, sql, params);
            },
            async commit() {
                if (inTx) {
                    dbInstance.exec('COMMIT;');
                    inTx = false;
                }
            },
            async rollback() {
                if (inTx) {
                    dbInstance.exec('ROLLBACK;');
                    inTx = false;
                }
            },
            release() {
                // Single connection handle in SQLite; nothing to release
            },
        };
    }

    const pool = getMysqlPool();
    const conn = await pool.getConnection();
    return {
        beginTransaction: () => conn.beginTransaction(),
        query: (sql, params = []) =>
            conn.query(
                sql,
                params.map((p) => (p === undefined ? null : p))
            ),
        commit: () => conn.commit(),
        rollback: () => conn.rollback(),
        release: () => conn.release(),
    };
}

async function testConnection() {
    const dialect = resolveDialect();
    const startNs = process.hrtime.bigint();
    try {
        await query('SELECT 1 AS ok');
        const latencyMs = Number(process.hrtime.bigint() - startNs) / 1e6;
        return { ok: true, dialect, latencyMs: Number(latencyMs.toFixed(2)) };
    } catch (error) {
        logger.error('Database health check failed', { dialect, error: error.message });
        return { ok: false, dialect, error: error.message };
    }
}

async function closePool() {
    if (mysqlPool) {
        await mysqlPool.end();
        mysqlPool = null;
    }
    if (sqliteDb) {
        sqliteDb.close();
        sqliteDb = null;
    }
}

module.exports = {
    query,
    execRaw,
    getConnection,
    testConnection,
    closePool,
    getDialect: resolveDialect,
};
