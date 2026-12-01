const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { ALLOWED_CATEGORIES, ALLOWED_ITEM_TYPES, ALLOWED_ITEM_STATUSES } = require('./validator');
const { dataopsQualityScore } = require('../utils/metrics');
const { logger } = require('../utils/logger');

const REPORTS_DIR = path.join(__dirname, '..', '..', 'reports');

function isValidIsoDate(val) {
    if (!val || typeof val !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(val)) return false;
    const d = new Date(`${val}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === val;
}

function isLowEntropyText(text) {
    const cleaned = String(text || '').trim();
    if (cleaned.length < 3) return true;
    const lettersOnly = cleaned.replace(/[^a-zA-Z]/g, '');
    if (lettersOnly.length >= 5 && !/[aeiouAEIOU]/.test(lettersOnly)) {
        return true;
    }
    if (/(.)\1{3,}/.test(cleaned)) {
        return true;
    }
    return false;
}

function normalizeText(value) {
    return String(value || '')
        .trim()
        .toLowerCase()
        .replace(/\s+/g, ' ');
}

async function runQualityCheck(db, { persist = true, writeFiles = false } = {}) {
    const runId = `dq-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const issues = [];

    const [students] = await db.query(
        'SELECT student_id, name, email, department, year_of_study FROM Student'
    );
    const [locations] = await db.query('SELECT location_id, location_name, building, floor FROM Location');
    const [items] = await db.query(
        `SELECT item_id, title, description, category, item_type, item_status,
                DATE_FORMAT(report_date, '%Y-%m-%d') AS report_date, student_id, location_id
         FROM Item`
    );
    const [claims] = await db.query(
        `SELECT claim_id, item_id, student_id,
                DATE_FORMAT(claim_date, '%Y-%m-%d') AS claim_date,
                claim_description, claim_status, reviewed_by
         FROM Claim`
    );

    const studentIds = new Set(students.map((s) => Number(s.student_id)));
    const locationIds = new Set(locations.map((l) => Number(l.location_id)));
    const itemMap = new Map(items.map((i) => [Number(i.item_id), i]));

    let missingFieldRecords = 0;
    let invalidRecords = 0;
    let duplicateRecords = 0;
    let consistencyAnomalies = 0;

    const recordIssue = (table, recordId, severity, rule, message) => {
        issues.push({ table, recordId, severity, rule, message });
    };

    // 1. Student checks
    const seenEmails = new Set();
    for (const s of students) {
        let hasMissing = false;
        let hasInvalid = false;

        if (!s.name || !String(s.name).trim() || !s.email || !s.department) {
            hasMissing = true;
            recordIssue('Student', s.student_id, 'HIGH', 'MISSING_FIELD', 'Missing required student field');
        }
        if (s.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.email)) {
            hasInvalid = true;
            recordIssue('Student', s.student_id, 'HIGH', 'INVALID_EMAIL', `Invalid email: ${s.email}`);
        }
        if (Number(s.year_of_study) < 1 || Number(s.year_of_study) > 6) {
            hasInvalid = true;
            recordIssue(
                'Student',
                s.student_id,
                'MEDIUM',
                'INVALID_RANGE',
                `year_of_study out of range: ${s.year_of_study}`
            );
        }
        const normEmail = normalizeText(s.email);
        if (seenEmails.has(normEmail)) {
            duplicateRecords += 1;
            recordIssue('Student', s.student_id, 'HIGH', 'DUPLICATE_EMAIL', `Duplicate email: ${s.email}`);
        }
        seenEmails.add(normEmail);

        if (hasMissing) missingFieldRecords += 1;
        if (hasInvalid) invalidRecords += 1;
    }

    // 2. Item checks
    const seenItemKeys = new Map();
    for (const item of items) {
        let hasMissing = false;
        let hasInvalid = false;

        if (!item.title || !String(item.title).trim() || !item.category) {
            hasMissing = true;
            recordIssue('Item', item.item_id, 'HIGH', 'MISSING_FIELD', 'Item title or category is empty');
        }
        if (!item.description || !String(item.description).trim()) {
            hasMissing = true;
            recordIssue('Item', item.item_id, 'LOW', 'MISSING_DESCRIPTION', 'Item description is blank');
        }
        if (!ALLOWED_CATEGORIES.includes(item.category)) {
            hasInvalid = true;
            recordIssue(
                'Item',
                item.item_id,
                'MEDIUM',
                'INVALID_CATEGORY',
                `Unknown category: ${item.category}`
            );
        }
        if (!ALLOWED_ITEM_TYPES.includes(item.item_type)) {
            hasInvalid = true;
            recordIssue('Item', item.item_id, 'HIGH', 'INVALID_ENUM', `Invalid item_type: ${item.item_type}`);
        }
        if (!ALLOWED_ITEM_STATUSES.includes(item.item_status)) {
            hasInvalid = true;
            recordIssue(
                'Item',
                item.item_id,
                'HIGH',
                'INVALID_ENUM',
                `Invalid item_status: ${item.item_status}`
            );
        }
        if (!isValidIsoDate(item.report_date)) {
            hasInvalid = true;
            recordIssue(
                'Item',
                item.item_id,
                'MEDIUM',
                'INVALID_DATE',
                `Invalid report_date: ${item.report_date}`
            );
        }
        if (isLowEntropyText(item.title)) {
            hasInvalid = true;
            recordIssue(
                'Item',
                item.item_id,
                'MEDIUM',
                'LOW_QUALITY_TEXT',
                `Suspicious or low-quality item title: '${item.title}'`
            );
        }
        if (!studentIds.has(Number(item.student_id)) || !locationIds.has(Number(item.location_id))) {
            hasInvalid = true;
            recordIssue(
                'Item',
                item.item_id,
                'CRITICAL',
                'ORPHAN_FOREIGN_KEY',
                'Broken student_id or location_id'
            );
        }

        const dupKey = `${normalizeText(item.title)}|${item.item_type}|${item.report_date}`;
        if (seenItemKeys.has(dupKey)) {
            duplicateRecords += 1;
            recordIssue(
                'Item',
                item.item_id,
                'MEDIUM',
                'DUPLICATE_ITEM',
                `Potential duplicate of Item #${seenItemKeys.get(dupKey)} ('${item.title}')`
            );
        } else {
            seenItemKeys.set(dupKey, item.item_id);
        }

        if (hasMissing) missingFieldRecords += 1;
        if (hasInvalid) invalidRecords += 1;
    }

    // 3. Claim checks
    const seenClaims = new Map();
    for (const claim of claims) {
        let hasMissing = false;
        let hasInvalid = false;

        if (!claim.claim_description || !String(claim.claim_description).trim()) {
            hasMissing = true;
            recordIssue('Claim', claim.claim_id, 'HIGH', 'MISSING_FIELD', 'Claim description is empty');
        }
        if (!['PENDING', 'APPROVED', 'REJECTED'].includes(claim.claim_status)) {
            hasInvalid = true;
            recordIssue(
                'Claim',
                claim.claim_id,
                'HIGH',
                'INVALID_ENUM',
                `Invalid claim_status: ${claim.claim_status}`
            );
        }
        if (!isValidIsoDate(claim.claim_date)) {
            hasInvalid = true;
            recordIssue(
                'Claim',
                claim.claim_id,
                'MEDIUM',
                'INVALID_DATE',
                `Invalid claim_date: ${claim.claim_date}`
            );
        }
        const linkedItem = itemMap.get(Number(claim.item_id));
        if (!linkedItem || !studentIds.has(Number(claim.student_id))) {
            hasInvalid = true;
            recordIssue(
                'Claim',
                claim.claim_id,
                'CRITICAL',
                'ORPHAN_FOREIGN_KEY',
                'Broken item_id or student_id'
            );
        } else {
            if (claim.claim_status === 'APPROVED' && linkedItem.item_status === 'OPEN') {
                consistencyAnomalies += 1;
                recordIssue(
                    'Claim',
                    claim.claim_id,
                    'HIGH',
                    'STATE_MISMATCH',
                    `Claim #${claim.claim_id} is APPROVED while Item #${linkedItem.item_id} is still OPEN`
                );
            }
            if (claim.claim_status !== 'PENDING' && !claim.reviewed_by) {
                consistencyAnomalies += 1;
                recordIssue(
                    'Claim',
                    claim.claim_id,
                    'MEDIUM',
                    'MISSING_REVIEWER',
                    `Reviewed claim #${claim.claim_id} (${claim.claim_status}) has null reviewed_by`
                );
            }
        }

        const claimKey = `${claim.item_id}|${claim.student_id}`;
        if (seenClaims.has(claimKey)) {
            duplicateRecords += 1;
            recordIssue(
                'Claim',
                claim.claim_id,
                'MEDIUM',
                'DUPLICATE_CLAIM',
                `Student #${claim.student_id} submitted multiple claims for Item #${claim.item_id}`
            );
        } else {
            seenClaims.set(claimKey, claim.claim_id);
        }

        if (hasMissing) missingFieldRecords += 1;
        if (hasInvalid) invalidRecords += 1;
    }

    const totalRecords = students.length + locations.length + items.length + claims.length;
    const problematicRecords = new Set(issues.map((i) => `${i.table}:${i.recordId}`)).size;
    const validRecords = Math.max(0, totalRecords - problematicRecords);
    const qualityScore = totalRecords === 0 ? 100 : Number(((validRecords / totalRecords) * 100).toFixed(2));

    dataopsQualityScore.set(qualityScore);

    const report = {
        runId,
        checkedAt: new Date().toISOString(),
        dialect: db.getDialect(),
        statistics: {
            totalRecords,
            validRecords,
            problematicRecords,
            invalidRecords,
            duplicateRecords,
            missingFieldRecords,
            consistencyAnomalies,
            qualityScore,
        },
        entityCounts: {
            students: students.length,
            locations: locations.length,
            items: items.length,
            claims: claims.length,
        },
        issueCount: issues.length,
        issues,
    };

    if (persist) {
        try {
            await db.query(
                `INSERT INTO DataQualityReport
                 (run_id, total_records, valid_records, invalid_records, duplicate_records, missing_field_records, quality_score, summary_json)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    runId,
                    totalRecords,
                    validRecords,
                    invalidRecords,
                    duplicateRecords,
                    missingFieldRecords,
                    qualityScore,
                    JSON.stringify(report),
                ]
            );
        } catch (err) {
            logger.warn('Could not persist DataQualityReport', { error: err.message });
        }
    }

    if (writeFiles) {
        fs.mkdirSync(REPORTS_DIR, { recursive: true });
        fs.writeFileSync(path.join(REPORTS_DIR, 'data-quality-latest.json'), JSON.stringify(report, null, 2));
        fs.writeFileSync(path.join(REPORTS_DIR, 'data-quality-latest.md'), formatMarkdownReport(report));
    }

    return report;
}

function formatMarkdownReport(report) {
    const s = report.statistics;
    const lines = [
        '# Smart Campus Lost & Found — Data Quality Report',
        '',
        `- **Run ID:** \`${report.runId}\``,
        `- **Checked At:** ${report.checkedAt}`,
        `- **Database Dialect:** \`${report.dialect}\``,
        `- **Quality Score:** **${s.qualityScore}%**`,
        '',
        '## Validation Statistics',
        '',
        '| Metric | Count |',
        '|---|---|',
        `| Total Records Checked | ${s.totalRecords} |`,
        `| Valid Clean Records | ${s.validRecords} |`,
        `| Records with Issues | ${s.problematicRecords} |`,
        `| Invalid Format / Value Records | ${s.invalidRecords} |`,
        `| Missing Field Records | ${s.missingFieldRecords} |`,
        `| Duplicate Records | ${s.duplicateRecords} |`,
        `| Consistency Anomalies | ${s.consistencyAnomalies} |`,
        '',
        '## Detected Quality Issues',
        '',
    ];

    if (report.issues.length === 0) {
        lines.push('No data quality issues detected.');
    } else {
        lines.push('| Table | Record ID | Severity | Rule | Details |');
        lines.push('|---|---|---|---|---|');
        for (const issue of report.issues) {
            lines.push(
                `| ${issue.table} | ${issue.recordId} | ${issue.severity} | \`${issue.rule}\` | ${issue.message} |`
            );
        }
    }
    lines.push('');
    return lines.join('\n');
}

module.exports = {
    runQualityCheck,
    formatMarkdownReport,
};
