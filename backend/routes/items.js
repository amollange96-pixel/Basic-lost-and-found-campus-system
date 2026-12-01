const express = require('express');
const router = express.Router();
const itemController = require('../controllers/itemController');

// Meta endpoints
router.get('/meta/locations', itemController.getLocations);
router.get('/meta/students', itemController.getStudents);
router.get('/smart-match', itemController.getSmartMatches);

// CRUD routes
router.get('/', itemController.getAllItems);
router.get('/:id', itemController.getItemById);
router.post('/', itemController.createItem);
router.put('/:id', itemController.updateItem);
router.delete('/:id', itemController.deleteItem);

module.exports = router;
