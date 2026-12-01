const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { validateEtlItem } = require('./validator');
const { recordAudit, recordLineage } = require('./lineageLogger');
const { runQualityCheck } = require('./qualityChecker');
const { dataopsPipelineRunsTotal } = require('../utils/metrics');
const { logger } = require('../utils/logger');

const DEFAULT_FEED_PATH = path.join(__dirname, '..', '..', 'data', 'incoming', 'campus_feed.json');

const CATEGORY_ALIASES = {
    electronics: 'Electronics',
    electronic: 'Electronics',
    'cards & ids': 'Cards & IDs',
    'id card': 'Cards & IDs',
    'id cards': 'Cards & IDs',
    'bags & wallets': 'Bags & Wallets',
    wallet: 'Bags & Wallets',
    bag: 'Bags & Wallets',
    'books & stationery': 'Books & Stationery',
    books: 'Books & Stationery',
    stationery: 'Books & Stationery',
    'personal accessories': 'Personal Accessories',
    accessories: 'Personal Accessories',
    keys: 'Keys',
    key: 'Keys',
    clothing: 'Clothing',
    clothes: 'Clothing',
    other: 'Other',
};

function cleanWhitespace(text) {
    return String(text || '')
        .trim()
        .replace(/\s+/g, ' ');
}

function normalizeDate(val) {
    if (!val) return new Date().toISOString().slice(0, 10);
    const trimmed = String(val).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
        return parsed.toISOString().slice(0, 10);
    }
    return trimmed;
}

/**
 * Transform stage: standardize strings, category aliases, item_type casing, and dates.
 */
function transformRecord(raw) {
    const steps = [];
    const transformed = { ...raw };

    if (typeof transformed.title === 'string') {
        transformed.title = cleanWhitespace(transformed.title);
        steps.push('trim_normalize_title');
    }
    if (typeof transformed.description === 'string') {
        transformed.description = cleanWhitespace(transformed.description);
        steps.push('trim_normalize_description');
    }
    if (typeof transformed.category === 'string') {
        const key = cleanWhitespace(transformed.category).toLowerCase();
        transformed.category = CATEGORY_ALIASES[key] || cleanWhitespace(transformed.category);
        steps.push('standardize_category');
    }
    if (typeof transformed.item_type === 'string') {
        transformed.item_type = cleanWhitespace(transformed.item_type).toUpperCase();
        steps.push('uppercase_item_type');
    }
    if (typeof transformed.item_status === 'string') {
        transformed.item_status = cleanWhitespace(transformed.item_status).toUpperCase();
        steps.push('uppercase_item_status');
    }
    if (transformed.report_date !== undefined) {
        transformed.report_date = normalizeDate(transformed.report_date);
        steps.push('normalize_iso_date');
    }

    const checksum = crypto
        .createHash('sha256')
        .update(
            JSON.stringify({
                title: (transformed.title || '').toLowerCase(),
                category: transformed.category,
                item_type: transformed.item_type,
                report_date: transformed.report_date,
            })
        )
        .digest('hex');

    return { transformed, steps, checksum };
}

/**
 * Extract stage: read batch records from JSON file or inline array.
 */
function extractRecords({ sourcePath = DEFAULT_FEED_PATH, records = null } = {}) {
    if (Array.isArray(records)) {
        return { sourceSystem: 'api_batch_payload', records };
    }
    if (!fs.existsSync(sourcePath)) {
        throw new Error(`ETL source file not found: ${sourcePath}`);
    }
    const rawContent = fs.readFileSync(sourcePath, 'utf8');
    const parsed = JSON.parse(rawContent);
    const extracted = Array.isArray(parsed) ? parsed : parsed.records || [];
    return {
        sourceSystem: path.basename(sourcePath),
        records: extracted,
    };
}

/**
 * Full ETVL Pipeline: Extract -> Transform -> Validate -> Load
 */
async function runEtlPipeline(db, options = {}) {
    const pipelineRunId = `etl-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const { sourceSystem, records } = extractRecords(options);

    const summary = {
        pipelineRunId,
        sourceSystem,
        extractedCount: records.length,
        loadedCount: 0,
        duplicateSkippedCount: 0,
        quarantinedCount: 0,
        loadedItemIds: [],
        quarantinedRecords: [],
    };

    const [students] = await db.query('SELECT student_id, LOWER(email) AS email FROM Student');
    const [locations] = await db.query('SELECT location_id, LOWER(location_name) AS name FROM Location');
    const [existingItems] = await db.query(
        `SELECT item_id, LOWER(title) AS title, item_type, DATE_FORMAT(report_date, '%Y-%m-%d') AS report_date
         FROM Item`
    );

    const studentIdSet = new Set(students.map((s) => Number(s.student_id)));
    const studentByEmail = new Map(students.map((s) => [s.email, Number(s.student_id)]));
    const locationIdSet = new Set(locations.map((l) => Number(l.location_id)));
    const locationByName = new Map(locations.map((l) => [l.name, Number(l.location_id)]));
    const existingKeys = new Set(
        existingItems.map((i) => `${cleanWhitespace(i.title).toLowerCase()}|${i.item_type}|${i.report_date}`)
    );

    try {
        for (const rawRecord of records) {
            const { transformed, steps, checksum } = transformRecord(rawRecord);
            const validation = validateEtlItem(transformed);

            const reasons = [...validation.errors];
            let resolvedStudentId = null;
            let resolvedLocationId = null;

            if (validation.valid) {
                const v = validation.value;
                resolvedStudentId = v.student_id
                    ? studentIdSet.has(Number(v.student_id))
                        ? Number(v.student_id)
                        : null
                    : studentByEmail.get(String(v.student_email || '').toLowerCase()) || null;

                resolvedLocationId = v.location_id
                    ? locationIdSet.has(Number(v.location_id))
                        ? Number(v.location_id)
                        : null
                    : locationByName.get(cleanWhitespace(v.location_name).toLowerCase()) || null;

                if (!resolvedStudentId) reasons.push('Referenced student does not exist');
                if (!resolvedLocationId) reasons.push('Referenced campus location does not exist');

                const dedupKey = `${v.title.toLowerCase()}|${v.item_type}|${v.report_date}`;
                if (existingKeys.has(dedupKey)) {
                    summary.duplicateSkippedCount += 1;
                    reasons.push('Duplicate item already exists in database');
                }

                if (reasons.length === 0) {
                    const conn = await db.getConnection();
                    try {
                        await conn.beginTransaction();
                        const [insertResult] = await conn.query(
                            `INSERT INTO Item (title, description, category, item_type, item_status, report_date, student_id, location_id)
                             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                            [
                                v.title,
                                v.description || '',
                                v.category,
                                v.item_type,
                                v.item_status || 'OPEN',
                                v.report_date,
                                resolvedStudentId,
                                resolvedLocationId,
                            ]
                        );
                        await conn.commit();

                        const newItemId = insertResult.insertId;
                        existingKeys.add(dedupKey);
                        summary.loadedCount += 1;
                        summary.loadedItemIds.push(newItemId);

                        await recordLineage(db, {
                            pipelineRunId,
                            sourceSystem,
                            targetTable: 'Item',
                            targetRecordId: newItemId,
                            transformationSteps: steps,
                            validationStatus: 'VALID',
                            checksum,
                        });
                        await recordAudit(db, {
                            entityType: 'Item',
                            entityId: newItemId,
                            action: 'ETL_LOAD',
                            actor: 'dataops_etl_pipeline',
                            afterState: {
                                ...v,
                                student_id: resolvedStudentId,
                                location_id: resolvedLocationId,
                            },
                            metadata: { pipelineRunId, sourceSystem, checksum },
                        });
                        continue;
                    } catch (err) {
                        await conn.rollback();
                        reasons.push(`Load failure: ${err.message}`);
                    } finally {
                        conn.release();
                    }
                }
            }

            // Quarantine invalid or duplicate records
            summary.quarantinedCount += 1;
            summary.quarantinedRecords.push({
                raw: rawRecord,
                reasons,
            });
            await db.query(
                `INSERT INTO QuarantineRecord (pipeline_run_id, source_entity, raw_payload, rejection_reasons)
                 VALUES (?, ?, ?, ?)`,
                [pipelineRunId, 'Item', JSON.stringify(rawRecord), JSON.stringify(reasons)]
            );
            await recordLineage(db, {
                pipelineRunId,
                sourceSystem,
                targetTable: 'QuarantineRecord',
                targetRecordId: null,
                transformationSteps: steps,
                validationStatus: 'QUARANTINED',
                checksum,
            });
        }

        const qualityReport = await runQualityCheck(db, {
            persist: true,
            writeFiles: Boolean(options.writeReportFiles),
        });
        summary.qualityScore = qualityReport.statistics.qualityScore;

        dataopsPipelineRunsTotal.inc({ pipeline: 'campus_items_etvl', status: 'success' });
        logger.info('DataOps ETVL pipeline completed', summary);
        return summary;
    } catch (err) {
        dataopsPipelineRunsTotal.inc({ pipeline: 'campus_items_etvl', status: 'failed' });
        logger.error('DataOps ETVL pipeline failed', { pipelineRunId, error: err.message });
        throw err;
    }
}

module.exports = {
    transformRecord,
    extractRecords,
    runEtlPipeline,
    DEFAULT_FEED_PATH,
};
