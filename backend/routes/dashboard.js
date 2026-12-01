const express = require('express');
const router = express.Router();
const db = require('../db');
const { logger } = require('../utils/logger');

// GET /api/dashboard - Returns aggregate statistics and recent items
router.get('/', async (req, res) => {
    try {
        // 1. Total counts by item type and status (Aggregate functions)
        const [counts] = await db.query(`
            SELECT 
                COUNT(CASE WHEN item_type = 'LOST' THEN 1 END) AS total_lost,
                COUNT(CASE WHEN item_type = 'FOUND' THEN 1 END) AS total_found,
                COUNT(CASE WHEN item_status = 'RETURNED' THEN 1 END) AS returned_items,
                COUNT(CASE WHEN item_status = 'OPEN' THEN 1 END) AS open_items,
                COUNT(CASE WHEN item_status = 'CLAIMED' THEN 1 END) AS claimed_items
            FROM Item
        `);

        // 2. Pending claims count
        const [claimCounts] = await db.query(`
            SELECT 
                COUNT(*) AS total_claims,
                COUNT(CASE WHEN claim_status = 'PENDING' THEN 1 END) AS pending_claims,
                COUNT(CASE WHEN claim_status = 'APPROVED' THEN 1 END) AS approved_claims,
                COUNT(CASE WHEN claim_status = 'REJECTED' THEN 1 END) AS rejected_claims
            FROM Claim
        `);

        // 3. Category distribution (GROUP BY category)
        const [categoryStats] = await db.query(`
            SELECT category, COUNT(*) AS count
            FROM Item
            GROUP BY category
            ORDER BY count DESC
        `);

        // 4. Recently reported items (JOIN with Student and Location)
        const [recentItems] = await db.query(`
            SELECT 
                I.item_id,
                I.title,
                I.category,
                I.item_type,
                I.item_status,
                DATE_FORMAT(I.report_date, '%Y-%m-%d') AS report_date,
                S.name AS reporter_name,
                L.location_name
            FROM Item I
            JOIN Student S ON I.student_id = S.student_id
            JOIN Location L ON I.location_id = L.location_id
            ORDER BY I.report_date DESC, I.item_id DESC
            LIMIT 6
        `);

        res.json({
            success: true,
            stats: {
                totalLost: counts[0].total_lost || 0,
                totalFound: counts[0].total_found || 0,
                returnedItems: counts[0].returned_items || 0,
                openItems: counts[0].open_items || 0,
                claimedItems: counts[0].claimed_items || 0,
                pendingClaims: claimCounts[0].pending_claims || 0,
                totalClaims: claimCounts[0].total_claims || 0,
            },
            categoryStats,
            recentItems,
        });
    } catch (error) {
        logger.error('Error fetching dashboard stats', { error: error.message });
        res.status(500).json({
            success: false,
            message: 'Database error fetching dashboard stats',
            error: error.message,
        });
    }
});

module.exports = router;
