/**
 * Routes des soumissions
 */
const express = require('express');
const router = express.Router();
const submissionController = require('../controllers/submissionController');
const { authenticate, authorize } = require('../middleware/auth');

router.use(authenticate);

router.post('/start', submissionController.startExam);
router.patch('/:id/answers', submissionController.saveAnswers);
router.post('/:id/submit', submissionController.submitExam);
router.post('/:id/log-activity', submissionController.logSuspiciousActivity);
router.get('/exam/:examId/live', authorize('professor', 'admin'), submissionController.getLiveStatus);

module.exports = router;
