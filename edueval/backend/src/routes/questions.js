/**
 * Routes des questions
 */
const express = require('express');
const { body } = require('express-validator');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { Question, Exam } = require('../models');
const { AppError } = require('../utils/errors');

router.use(authenticate);

// Ajouter une question
router.post('/', authorize('professor', 'admin'), [
  body('examId').isUUID(),
  body('questionText').trim().notEmpty(),
  body('options').isArray({ min: 2 }),
], validate, async (req, res, next) => {
  try {
    const { examId, questionText, questionType, options, points, explanation } = req.body;
    const exam = await Exam.findOne({ where: { id: examId, professor_id: req.user.userId } });
    if (!exam) throw new AppError('Examen non trouvé', 404);

    const count = await Question.count({ where: { exam_id: examId } });
    const q = await Question.create({
      exam_id: examId,
      question_text: questionText,
      question_type: questionType || 'single_choice',
      options,
      points: points || 1,
      explanation,
      order_index: count,
    });

    // Recalculer total_points
    const all = await Question.findAll({ where: { exam_id: examId } });
    await exam.update({ total_points: all.reduce((s, q) => s + q.points, 0) });

    res.status(201).json({ question: q });
  } catch (err) { next(err); }
});

// Modifier une question
router.put('/:id', authorize('professor', 'admin'), async (req, res, next) => {
  try {
    const q = await Question.findByPk(req.params.id, {
      include: [{ model: Exam, as: 'exam' }],
    });
    if (!q || q.exam.professor_id !== req.user.userId) throw new AppError('Question non trouvée', 404);

    const { questionText, questionType, options, points, explanation, orderIndex } = req.body;
    await q.update({
      question_text: questionText ?? q.question_text,
      question_type: questionType ?? q.question_type,
      options: options ?? q.options,
      points: points ?? q.points,
      explanation: explanation ?? q.explanation,
      order_index: orderIndex ?? q.order_index,
    });

    res.json({ question: q });
  } catch (err) { next(err); }
});

// Supprimer une question
router.delete('/:id', authorize('professor', 'admin'), async (req, res, next) => {
  try {
    const q = await Question.findByPk(req.params.id, {
      include: [{ model: Exam, as: 'exam' }],
    });
    if (!q || q.exam.professor_id !== req.user.userId) throw new AppError('Question non trouvée', 404);
    await q.destroy();
    res.json({ message: 'Question supprimée' });
  } catch (err) { next(err); }
});

// Réordonner les questions
router.patch('/reorder', authorize('professor', 'admin'), async (req, res, next) => {
  try {
    const { examId, orderedIds } = req.body;
    const exam = await Exam.findOne({ where: { id: examId, professor_id: req.user.userId } });
    if (!exam) throw new AppError('Examen non trouvé', 404);

    await Promise.all(orderedIds.map((id, idx) =>
      Question.update({ order_index: idx }, { where: { id, exam_id: examId } })
    ));

    res.json({ message: 'Ordre mis à jour' });
  } catch (err) { next(err); }
});

module.exports = router;


// ─── Routes des soumissions ──────────────────────────────────
const submissionRouter = express.Router();
const submissionController = require('../controllers/submissionController');

submissionRouter.use(authenticate);

submissionRouter.post('/start', submissionController.startExam);
submissionRouter.patch('/:id/answers', submissionController.saveAnswers);
submissionRouter.post('/:id/submit', submissionController.submitExam);
submissionRouter.post('/:id/log-activity', submissionController.logSuspiciousActivity);
submissionRouter.get('/exam/:examId/live', authorize('professor', 'admin'), submissionController.getLiveStatus);

module.exports.submissionsRouter = submissionRouter;
module.exports = router;
