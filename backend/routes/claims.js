const express = require('express');
const router = express.Router();
const claimController = require('../controllers/claimController');

// Claim endpoints
router.get('/', claimController.getAllClaims);
router.post('/', claimController.createClaim);
router.put('/:id/review', claimController.reviewClaim);

module.exports = router;
