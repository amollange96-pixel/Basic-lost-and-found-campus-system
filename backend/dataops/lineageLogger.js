const { logger } = require('../utils/logger');

function safeStringify(value) {
    if (value === undefined || value === null) return null;
    if (typeof value === 'string') return value;
    try {
        return JSON.stringify(value);
    } catch {
        return String(value);
    }
}

async function recordAudit(
    db,
    {
        entityType,
        entityId = null,
        action,
        actor = 'system',
        beforeState = null,
        afterState = null,
        metadata = null,
    }
) {
    try {
        await db.query(
            `INSERT INTO AuditLog (entity_type, entity_id, action, actor, before_state, after_state, metadata)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
                entityType,
                entityId !== null && entityId !== undefined ? String(entityId) : null,
                action,
                actor,
                safeStringify(beforeState),
                safeStringify(afterState),
                safeStringify(metadata),
            ]
        );
    } catch (err) {
        // Audit failure should never crash the primary transaction unless critical
        logger.warn('Failed to write AuditLog record', {
            entityType,
            entityId,
            action,
            error: err.message,
        });
    }
}

async function recordLineage(
    db,
    {
        pipelineRunId,
        sourceSystem,
        targetTable,
        targetRecordId = null,
        transformationSteps = [],
        validationStatus = 'VALID',
        checksum = null,
    }
) {
    try {
        await db.query(
            `INSERT INTO DataLineage (pipeline_run_id, source_system, target_table, target_record_id, transformation_steps, validation_status, checksum)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
                pipelineRunId,
                sourceSystem,
                targetTable,
                targetRecordId !== null && targetRecordId !== undefined ? String(targetRecordId) : null,
                safeStringify(transformationSteps),
                validationStatus,
                checksum,
            ]
        );
    } catch (err) {
        logger.warn('Failed to write DataLineage record', {
            pipelineRunId,
            targetTable,
            error: err.message,
        });
    }
}

module.exports = {
    recordAudit,
    recordLineage,
};
