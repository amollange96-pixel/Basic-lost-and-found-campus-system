module.exports = {
    version: '002',
    name: 'dataops_audit_lineage',
    async up(db) {
        const dialect = db.getDialect();

        if (dialect === 'sqlite') {
            await db.execRaw(`
                CREATE TABLE IF NOT EXISTS AuditLog (
                    audit_id INTEGER PRIMARY KEY AUTOINCREMENT,
                    entity_type TEXT NOT NULL,
                    entity_id TEXT,
                    action TEXT NOT NULL,
                    actor TEXT NOT NULL DEFAULT 'system',
                    before_state TEXT,
                    after_state TEXT,
                    metadata TEXT,
                    created_at TEXT NOT NULL DEFAULT (datetime('now'))
                );

                CREATE TABLE IF NOT EXISTS DataLineage (
                    lineage_id INTEGER PRIMARY KEY AUTOINCREMENT,
                    pipeline_run_id TEXT NOT NULL,
                    source_system TEXT NOT NULL,
                    target_table TEXT NOT NULL,
                    target_record_id TEXT,
                    transformation_steps TEXT,
                    validation_status TEXT CHECK(validation_status IN ('VALID','QUARANTINED')) NOT NULL,
                    checksum TEXT,
                    ingested_at TEXT NOT NULL DEFAULT (datetime('now'))
                );

                CREATE TABLE IF NOT EXISTS DataQualityReport (
                    report_id INTEGER PRIMARY KEY AUTOINCREMENT,
                    run_id TEXT NOT NULL,
                    checked_at TEXT NOT NULL DEFAULT (datetime('now')),
                    total_records INTEGER NOT NULL,
                    valid_records INTEGER NOT NULL,
                    invalid_records INTEGER NOT NULL,
                    duplicate_records INTEGER NOT NULL,
                    missing_field_records INTEGER NOT NULL,
                    quality_score REAL NOT NULL,
                    summary_json TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS QuarantineRecord (
                    quarantine_id INTEGER PRIMARY KEY AUTOINCREMENT,
                    pipeline_run_id TEXT NOT NULL,
                    source_entity TEXT NOT NULL,
                    raw_payload TEXT NOT NULL,
                    rejection_reasons TEXT NOT NULL,
                    quarantined_at TEXT NOT NULL DEFAULT (datetime('now'))
                );

                CREATE INDEX IF NOT EXISTS idx_audit_entity ON AuditLog(entity_type, entity_id);
                CREATE INDEX IF NOT EXISTS idx_lineage_run ON DataLineage(pipeline_run_id);
                CREATE INDEX IF NOT EXISTS idx_quarantine_run ON QuarantineRecord(pipeline_run_id);
            `);
            return;
        }

        await db.execRaw(`
            CREATE TABLE IF NOT EXISTS AuditLog (
                audit_id INT PRIMARY KEY AUTO_INCREMENT,
                entity_type VARCHAR(50) NOT NULL,
                entity_id VARCHAR(64) NULL,
                action VARCHAR(50) NOT NULL,
                actor VARCHAR(100) NOT NULL DEFAULT 'system',
                before_state LONGTEXT NULL,
                after_state LONGTEXT NULL,
                metadata LONGTEXT NULL,
                created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS DataLineage (
                lineage_id INT PRIMARY KEY AUTO_INCREMENT,
                pipeline_run_id VARCHAR(64) NOT NULL,
                source_system VARCHAR(100) NOT NULL,
                target_table VARCHAR(64) NOT NULL,
                target_record_id VARCHAR(64) NULL,
                transformation_steps LONGTEXT NULL,
                validation_status ENUM('VALID', 'QUARANTINED') NOT NULL,
                checksum VARCHAR(128) NULL,
                ingested_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS DataQualityReport (
                report_id INT PRIMARY KEY AUTO_INCREMENT,
                run_id VARCHAR(64) NOT NULL,
                checked_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                total_records INT NOT NULL,
                valid_records INT NOT NULL,
                invalid_records INT NOT NULL,
                duplicate_records INT NOT NULL,
                missing_field_records INT NOT NULL,
                quality_score DECIMAL(5,2) NOT NULL,
                summary_json LONGTEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS QuarantineRecord (
                quarantine_id INT PRIMARY KEY AUTO_INCREMENT,
                pipeline_run_id VARCHAR(64) NOT NULL,
                source_entity VARCHAR(50) NOT NULL,
                raw_payload LONGTEXT NOT NULL,
                rejection_reasons LONGTEXT NOT NULL,
                quarantined_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
        `);
    },
    async down(db) {
        await db.execRaw(`
            DROP TABLE IF EXISTS QuarantineRecord;
            DROP TABLE IF EXISTS DataQualityReport;
            DROP TABLE IF EXISTS DataLineage;
            DROP TABLE IF EXISTS AuditLog;
        `);
    },
};
