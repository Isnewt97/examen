/**
 * Routes des examens
 */
const express = require('express');
const multer = require('multer');
const path = require('path');
const { body, param, query } = require('express-validator');
const router = express.Router();
const examController = require('../controllers/examController');
const { authenticate, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');

// Config upload PDF
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, process.env.UPLOAD_DIR || './uploads'),
  filename: (req, file, cb) => {
    const unique = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, `pdf-${unique}${path.extname(file.originalname)}`);
  },
});
const upload = multer({
  storage,
  limits: { fileSize: parseInt(process.env.MAX_FILE_SIZE) || 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'application/pdf') cb(null, true);
    else cb(new Error('Seuls les fichiers PDF sont acceptés'));
  },
});

// ─── Routes professeur ────────────────────────────────────────
router.use(authenticate);

// Liste + création
router.get('/', authorize('professor', 'admin'), examController.getExams);
router.post('/', authorize('professor', 'admin'), [
  body('title').trim().isLength({ min: 3, max: 255 }),
  body('durationMinutes').isInt({ min: 1, max: 480 }),
], validate, examController.createExam);

// Accès étudiant par code (avant :id pour éviter conflit)
router.get('/code/:code', examController.getExamByCode);

// CRUD par ID
router.get('/:id', examController.getExam);
router.put('/:id', authorize('professor', 'admin'), examController.updateExam);
router.delete('/:id', authorize('professor', 'admin'), examController.deleteExam);

// Actions sur un examen
router.post('/:id/publish', authorize('professor', 'admin'), examController.publishExam);
router.post('/:id/close', authorize('professor', 'admin'), examController.closeExam);

// Import PDF + génération QCM
router.post('/:id/import-pdf',
  authorize('professor', 'admin'),
  upload.single('pdf'),
  examController.importPDF
);

// Questions pour l'étudiant (session active requise)
router.get('/:id/questions-for-student', examController.getExamQuestionsForStudent);

// Résultats (professeur)
router.get('/:examId/results', authorize('professor', 'admin'), examController.getExamResults);
router.get('/:examId/export-pdf', authorize('professor', 'admin'), require('../controllers/submissionController').exportResultsPDF);

module.exports = router;
