const crypto = require('crypto');
const db = require('../db');
const { validateClaimCreate, validateClaimReview } = require('../dataops/validator');
const { recordAudit, recordLineage } = require('../dataops/lineageLogger');
const { logger } = require('../utils/logger');

function parsePositiveInt(raw) {
    const num = Number(raw);
    if (!Number.isInteger(num) || num <= 0) return null;
    return num;
}

// GET /api/claims - Fetch all claims with joins
exports.getAllClaims = async (req, res) => {
    try {
        const { status, student_id } = req.query;

        let query = `
            SELECT 
                C.claim_id,
                C.item_id,
                C.student_id,
                DATE_FORMAT(C.claim_date, '%Y-%m-%d') AS claim_date,
                C.claim_description,
                C.claim_status,
                C.reviewed_by,
                I.title AS item_title,
                I.category AS item_category,
                I.item_type,
                I.item_status,
                S.name AS claimant_name,
                S.email AS claimant_email,
                S.department AS claimant_department,
                L.location_name,
                A.admin_name AS reviewer_name
            FROM Claim C
            INNER JOIN Item I ON C.item_id = I.item_id
            INNER JOIN Student S ON C.student_id = S.student_id
            INNER JOIN Location L ON I.location_id = L.location_id
            LEFT JOIN Admin A ON C.reviewed_by = A.admin_id
            WHERE 1=1
        `;

        const params = [];

        if (status && status !== 'ALL') {
            query += ` AND C.claim_status = ?`;
            params.push(status);
        }

        if (student_id) {
            query += ` AND C.student_id = ?`;
            params.push(student_id);
        }

        query += ` ORDER BY C.claim_date DESC, C.claim_id DESC`;

        const [rows] = await db.query(query, params);
        res.json({ success: true, count: rows.length, data: rows });
    } catch (error) {
        logger.error('Error fetching claims', { error: error.message });
        res.status(500).json({
            success: false,
            message: 'Database error fetching claims',
            error: error.message,
        });
    }
};

// POST /api/claims - Submit a new claim for an item
exports.createClaim = async (req, res) => {
    try {
        const validation = validateClaimCreate(req.body);
        if (!validation.valid) {
            return res.status(400).json({
                success: false,
                message: validation.errors.join('; '),
                errors: validation.errors,
            });
        }

        const { item_id, student_id, claim_description, claim_date } = validation.value;

        const [items] = await db.query('SELECT item_id, item_status, title FROM Item WHERE item_id = ?', [
            item_id,
        ]);
        if (items.length === 0) {
            return res.status(404).json({ success: false, message: 'Selected item does not exist' });
        }

        if (items[0].item_status !== 'OPEN') {
            return res.status(400).json({
                success: false,
                message: `Cannot submit claim for item with status '${items[0].item_status}'`,
            });
        }

        const [students] = await db.query('SELECT student_id FROM Student WHERE student_id = ?', [
            student_id,
        ]);
        if (students.length === 0) {
            return res.status(400).json({ success: false, message: 'Referenced student_id does not exist' });
        }

        const date = claim_date || new Date().toISOString().slice(0, 10);

        const insertQuery = `
            INSERT INTO Claim (item_id, student_id, claim_date, claim_description, claim_status)
            VALUES (?, ?, ?, ?, 'PENDING')
        `;

        const [result] = await db.query(insertQuery, [item_id, student_id, date, claim_description]);

        const checksum = crypto
            .createHash('sha256')
            .update(JSON.stringify({ item_id, student_id, date, claim_description }))
            .digest('hex');

        await recordAudit(db, {
            entityType: 'Claim',
            entityId: result.insertId,
            action: 'CREATE',
            actor: `student:${student_id}`,
            afterState: { item_id, student_id, claim_date: date, claim_description, claim_status: 'PENDING' },
        });
        await recordLineage(db, {
            pipelineRunId: `api-${Date.now()}`,
            sourceSystem: 'rest_api_claims',
            targetTable: 'Claim',
            targetRecordId: result.insertId,
            transformationSteps: ['joi_schema_validation', 'open_item_verification'],
            validationStatus: 'VALID',
            checksum,
        });

        return res.status(201).json({
            success: true,
            message: 'Claim submitted successfully and is pending admin verification.',
            claimId: result.insertId,
        });
    } catch (error) {
        logger.error('Error submitting claim', { error: error.message });
        return res
            .status(500)
            .json({ success: false, message: 'Database error submitting claim', error: error.message });
    }
};

// PUT /api/claims/:id/review - Admin Approve or Reject (Demonstrates TCL Transaction)
exports.reviewClaim = async (req, res) => {
    const claimId = parsePositiveInt(req.params.id);
    if (!claimId) {
        return res.status(400).json({ success: false, message: 'Invalid claim ID' });
    }

    const validation = validateClaimReview(req.body);
    if (!validation.valid) {
        return res.status(400).json({
            success: false,
            message: validation.errors.join('; '),
            errors: validation.errors,
        });
    }

    const { action, admin_id: reviewerId } = validation.value;

    let connection;
    try {
        connection = await db.getConnection();

        const [admins] = await connection.query('SELECT admin_id FROM Admin WHERE admin_id = ?', [
            reviewerId,
        ]);
        if (admins.length === 0) {
            return res.status(400).json({ success: false, message: 'Referenced admin_id does not exist' });
        }

        // --- TCL: START TRANSACTION ---
        await connection.beginTransaction();

        const [claimRows] = await connection.query(
            'SELECT claim_id, item_id, claim_status FROM Claim WHERE claim_id = ? FOR UPDATE',
            [claimId]
        );

        if (claimRows.length === 0) {
            await connection.rollback();
            return res.status(404).json({ success: false, message: 'Claim not found' });
        }

        if (claimRows[0].claim_status !== 'PENDING') {
            await connection.rollback();
            return res.status(409).json({
                success: false,
                message: `Claim #${claimId} has already been ${claimRows[0].claim_status}`,
            });
        }

        const itemId = claimRows[0].item_id;

        await connection.query(`UPDATE Claim SET claim_status = ?, reviewed_by = ? WHERE claim_id = ?`, [
            action,
            reviewerId,
            claimId,
        ]);

        if (action === 'APPROVED') {
            await connection.query(`UPDATE Item SET item_status = 'CLAIMED' WHERE item_id = ?`, [itemId]);
            await connection.query(
                `UPDATE Claim SET claim_status = 'REJECTED', reviewed_by = ? 
                 WHERE item_id = ? AND claim_id != ? AND claim_status = 'PENDING'`,
                [reviewerId, itemId, claimId]
            );
        }

        // --- TCL: COMMIT TRANSACTION ---
        await connection.commit();

        await recordAudit(db, {
            entityType: 'Claim',
            entityId: claimId,
            action: 'REVIEW',
            actor: `admin:${reviewerId}`,
            beforeState: claimRows[0],
            afterState: { claim_id: claimId, item_id: itemId, claim_status: action, reviewed_by: reviewerId },
        });

        return res.json({
            success: true,
            message: `Claim successfully marked as ${action} (Transaction Committed)`,
        });
    } catch (error) {
        if (connection) {
            try {
                await connection.rollback();
            } catch {
                // Ignore rollback errors if transaction had not begun
            }
        }
        logger.error('Error reviewing claim, transaction rolled back', { error: error.message });
        return res.status(500).json({
            success: false,
            message: 'Transaction rolled back due to error',
            error: error.message,
        });
    } finally {
        if (connection) {
            connection.release();
        }
    }
};
