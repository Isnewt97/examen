/**
 * Contrôleur des évaluations (Exams)
 * CRUD complet + import PDF + gestion du cycle de vie
 */

const { Op } = require('sequelize');
const { v4: uuidv4 } = require('uuid');
const { Exam, Question, Submission, User } = require('../models');
const { generateQCMFromPDF } = require('../services/aiService');
const { parsePDF } = require('../services/pdfService');
const { AppError } = require('../utils/errors');
const logger = require('../utils/logger');

/**
 * Génère un code d'accès unique formaté (ex: MATH-2024-XK7P)
 */
function generateAccessCode(subject = 'EXAM') {
  const prefix = subject.substring(0, 4).toUpperCase().replace(/[^A-Z]/g, 'X');
  const year = new Date().getFullYear();
  const random = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `${prefix}-${year}-${random}`;
}

/**
 * GET /api/exams
 * Liste des examens du professeur connecté
 */
exports.getExams = async (req, res, next) => {
  try {
    const { page = 1, limit = 10, status, search } = req.query;
    const offset = (page - 1) * limit;

    const where = { professor_id: req.user.userId };
    if (status) where.status = status;
    if (search) {
      where[Op.or] = [
        { title: { [Op.iLike]: `%${search}%` } },
        { subject: { [Op.iLike]: `%${search}%` } },
      ];
    }

    const { count, rows: exams } = await Exam.findAndCountAll({
      where,
      order: [['created_at', 'DESC']],
      limit: parseInt(limit),
      offset,
      include: [{
        model: Question,
        as: 'questions',
        attributes: ['id'],
      }],
    });

    // Enrichir avec stats de soumissions
    const examsWithStats = await Promise.all(exams.map(async (exam) => {
      const submissionsCount = await Submission.count({ where: { exam_id: exam.id } });
      const submittedCount = await Submission.count({
        where: { exam_id: exam.id, status: { [Op.in]: ['submitted', 'auto_submitted', 'graded'] } },
      });

      return {
        ...exam.toJSON(),
        questionsCount: exam.questions?.length || 0,
        submissionsCount,
        submittedCount,
      };
    }));

    res.json({
      exams: examsWithStats,
      pagination: {
        total: count,
        page: parseInt(page),
        limit: parseInt(limit),
        pages: Math.ceil(count / limit),
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/exams
 * Créer une nouvelle évaluation
 */
exports.createExam = async (req, res, next) => {
  try {
    const {
      title, description, subject, durationMinutes,
      showScoreToStudent, randomizeQuestions, randomizeAnswers,
      allowReview, maxAttempts, passingScore,
      antiCheatEnabled, maxTabSwitches,
      startsAt, endsAt, exportHeader,
    } = req.body;

    const exam = await Exam.create({
      professor_id: req.user.userId,
      title,
      description,
      subject,
      duration_minutes: durationMinutes,
      show_score_to_student: showScoreToStudent ?? true,
      randomize_questions: randomizeQuestions ?? false,
      randomize_answers: randomizeAnswers ?? false,
      allow_review: allowReview ?? true,
      max_attempts: maxAttempts ?? 1,
      passing_score: passingScore,
      anti_cheat_enabled: antiCheatEnabled ?? false,
      max_tab_switches: maxTabSwitches ?? 3,
      starts_at: startsAt,
      ends_at: endsAt,
      export_header: exportHeader ?? {},
    });

    logger.info(`Examen créé: ${exam.id} par ${req.user.userId}`);

    res.status(201).json({ exam });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/exams/:id
 * Détails d'un examen avec questions
 */
exports.getExam = async (req, res, next) => {
  try {
    const exam = await Exam.findOne({
      where: { id: req.params.id, professor_id: req.user.userId },
      include: [{
        model: Question,
        as: 'questions',
        order: [['order_index', 'ASC']],
      }],
    });

    if (!exam) throw new AppError('Évaluation non trouvée', 404);

    res.json({ exam });
  } catch (error) {
    next(error);
  }
};

/**
 * PUT /api/exams/:id
 * Modifier un examen (seulement en draft)
 */
exports.updateExam = async (req, res, next) => {
  try {
    const exam = await Exam.findOne({
      where: { id: req.params.id, professor_id: req.user.userId },
    });

    if (!exam) throw new AppError('Évaluation non trouvée', 404);
    if (exam.status === 'active') {
      throw new AppError('Impossible de modifier un examen en cours', 400);
    }

    const allowedFields = [
      'title', 'description', 'subject', 'duration_minutes',
      'show_score_to_student', 'randomize_questions', 'randomize_answers',
      'allow_review', 'max_attempts', 'passing_score',
      'anti_cheat_enabled', 'max_tab_switches',
      'starts_at', 'ends_at', 'export_header',
    ];

    const updates = {};
    allowedFields.forEach(field => {
      const camelKey = field.replace(/_([a-z])/g, (_, l) => l.toUpperCase());
      if (req.body[camelKey] !== undefined) updates[field] = req.body[camelKey];
    });

    await exam.update(updates);
    res.json({ exam });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/exams/:id/publish
 * Publier un examen (génère le code d'accès)
 */
exports.publishExam = async (req, res, next) => {
  try {
    const exam = await Exam.findOne({
      where: { id: req.params.id, professor_id: req.user.userId },
      include: [{ model: Question, as: 'questions' }],
    });

    if (!exam) throw new AppError('Évaluation non trouvée', 404);
    if (exam.status !== 'draft') throw new AppError('L\'examen est déjà publié', 400);
    if (!exam.questions || exam.questions.length === 0) {
      throw new AppError('Impossible de publier un examen sans questions', 400);
    }

    // Générer un code unique
    let accessCode;
    let attempts = 0;
    do {
      accessCode = generateAccessCode(exam.subject || exam.title);
      const existing = await Exam.findOne({ where: { access_code: accessCode } });
      if (!existing) break;
      attempts++;
    } while (attempts < 10);

    // Calculer le total des points
    const totalPoints = exam.questions.reduce((sum, q) => sum + (q.points || 1), 0);

    await exam.update({
      status: 'published',
      access_code: accessCode,
      total_points: totalPoints,
      published_at: new Date(),
    });

    logger.info(`Examen publié: ${exam.id}, code: ${accessCode}`);

    res.json({
      exam,
      accessCode,
      message: `Examen publié avec le code d'accès: ${accessCode}`,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/exams/:id/close
 * Fermer un examen (plus de nouvelles soumissions)
 */
exports.closeExam = async (req, res, next) => {
  try {
    const exam = await Exam.findOne({
      where: { id: req.params.id, professor_id: req.user.userId },
    });

    if (!exam) throw new AppError('Évaluation non trouvée', 404);

    await exam.update({ status: 'closed' });

    // Soumettre automatiquement les copies en cours
    await Submission.update(
      {
        status: 'auto_submitted',
        submitted_at: new Date(),
      },
      {
        where: { exam_id: exam.id, status: 'in_progress' },
      }
    );

    res.json({ message: 'Examen fermé', exam });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/exams/code/:code
 * Accès étudiant à un examen par son code
 */
exports.getExamByCode = async (req, res, next) => {
  try {
    const exam = await Exam.findOne({
      where: {
        access_code: req.params.code.toUpperCase(),
        status: { [Op.in]: ['published', 'active'] },
      },
      include: [{
        model: User,
        as: 'professor',
        attributes: ['first_name', 'last_name', 'institution'],
      }],
      attributes: { exclude: ['source_pdf_path'] },
    });

    if (!exam) throw new AppError('Code d\'accès invalide ou épreuve non disponible', 404);

    // Vérifier les dates si définies
    const now = new Date();
    if (exam.starts_at && exam.starts_at > now) {
      throw new AppError(`Cette épreuve débute le ${exam.starts_at.toLocaleDateString('fr-FR')}`, 400);
    }
    if (exam.ends_at && exam.ends_at < now) {
      throw new AppError('Cette épreuve est terminée', 400);
    }

    // Vérifier si l'étudiant a déjà tenté cet examen
    const existingSubmission = await Submission.findOne({
      where: {
        exam_id: exam.id,
        student_id: req.user.userId,
        status: { [Op.in]: ['submitted', 'auto_submitted', 'graded'] },
      },
    });

    if (existingSubmission && existingSubmission.attempt_number >= exam.max_attempts) {
      throw new AppError(`Vous avez déjà passé cette épreuve (max ${exam.max_attempts} tentative(s))`, 403);
    }

    // Retourner les infos sans les réponses correctes
    const examData = exam.toJSON();
    delete examData.questions; // Pas de questions à cette étape

    res.json({
      exam: {
        id: examData.id,
        title: examData.title,
        description: examData.description,
        subject: examData.subject,
        durationMinutes: examData.duration_minutes,
        questionsCount: await Question.count({ where: { exam_id: exam.id } }),
        professor: examData.professor,
        antiCheatEnabled: examData.anti_cheat_enabled,
      },
      alreadyAttempted: !!existingSubmission,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/exams/:id/questions-for-student
 * Questions pour l'étudiant (sans les bonnes réponses)
 */
exports.getExamQuestionsForStudent = async (req, res, next) => {
  try {
    // Vérifier que l'étudiant a une soumission en cours
    const submission = await Submission.findOne({
      where: {
        exam_id: req.params.id,
        student_id: req.user.userId,
        status: 'in_progress',
      },
    });

    if (!submission) throw new AppError('Aucune session d\'examen active', 403);

    const exam = await Exam.findByPk(req.params.id, {
      include: [{
        model: Question,
        as: 'questions',
        order: [['order_index', 'ASC']],
      }],
    });

    if (!exam) throw new AppError('Évaluation non trouvée', 404);

    // Supprimer les informations sur les bonnes réponses
    let questions = exam.questions.map(q => ({
      id: q.id,
      questionText: q.question_text,
      questionType: q.question_type,
      points: q.points,
      orderIndex: q.order_index,
      imageUrl: q.image_url,
      options: q.options.map(opt => ({
        id: opt.id,
        text: opt.text,
        // Ne pas envoyer is_correct !
      })),
    }));

    // Mélanger si activé
    if (exam.randomize_questions) {
      questions = questions.sort(() => Math.random() - 0.5);
    }
    if (exam.randomize_answers) {
      questions = questions.map(q => ({
        ...q,
        options: q.options.sort(() => Math.random() - 0.5),
      }));
    }

    // Calculer le temps restant
    const elapsed = Math.floor((new Date() - submission.started_at) / 1000);
    const totalSeconds = exam.duration_minutes * 60;
    const remainingSeconds = Math.max(0, totalSeconds - elapsed);

    res.json({
      questions,
      submissionId: submission.id,
      remainingSeconds,
      currentAnswers: submission.answers,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/exams/:id
 * Supprimer un examen (seulement draft)
 */
exports.deleteExam = async (req, res, next) => {
  try {
    const exam = await Exam.findOne({
      where: { id: req.params.id, professor_id: req.user.userId },
    });

    if (!exam) throw new AppError('Évaluation non trouvée', 404);
    if (!['draft', 'archived'].includes(exam.status)) {
      throw new AppError('Impossible de supprimer un examen publié. Archivez-le d\'abord.', 400);
    }

    await exam.destroy();
    res.json({ message: 'Évaluation supprimée' });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/exams/:id/import-pdf
 * Import PDF + génération QCM par IA
 */
exports.importPDF = async (req, res, next) => {
  try {
    const exam = await Exam.findOne({
      where: { id: req.params.id, professor_id: req.user.userId },
    });

    if (!exam) throw new AppError('Évaluation non trouvée', 404);
    if (!req.file) throw new AppError('Fichier PDF requis', 400);

    const { numQuestions = 10, difficulty = 'medium', language = 'fr' } = req.body;

    // 1. Extraire le texte du PDF
    logger.info(`Extraction PDF: ${req.file.path}`);
    const pdfText = await parsePDF(req.file.path);

    if (!pdfText || pdfText.trim().length < 100) {
      throw new AppError('Le PDF ne contient pas assez de texte exploitable', 400);
    }

    // 2. Générer les QCM via IA
    logger.info(`Génération QCM IA: ${numQuestions} questions`);
    const generatedQuestions = await generateQCMFromPDF(pdfText, {
      numQuestions: parseInt(numQuestions),
      difficulty,
      language,
      examTitle: exam.title,
      subject: exam.subject,
    });

    // 3. Sauvegarder le chemin PDF et les questions
    await exam.update({ source_pdf_path: req.file.path });

    // Supprimer les anciennes questions si existantes
    await Question.destroy({ where: { exam_id: exam.id } });

    // Créer les nouvelles questions
    const questions = await Question.bulkCreate(
      generatedQuestions.map((q, idx) => ({
        exam_id: exam.id,
        question_text: q.question,
        question_type: q.type || 'single_choice',
        options: q.options,
        points: q.points || 1,
        explanation: q.explanation,
        order_index: idx,
      }))
    );

    // Recalculer le total des points
    const totalPoints = questions.reduce((sum, q) => sum + q.points, 0);
    await exam.update({ total_points: totalPoints });

    logger.info(`${questions.length} questions générées pour l'examen ${exam.id}`);

    res.json({
      message: `${questions.length} questions générées avec succès`,
      questions,
      totalPoints,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/exams/:id/results
 * Résultats complets d'un examen
 */
exports.getExamResults = async (req, res, next) => {
  try {
    const exam = await Exam.findOne({
      where: { id: req.params.id, professor_id: req.user.userId },
      include: [{ model: Question, as: 'questions' }],
    });

    if (!exam) throw new AppError('Évaluation non trouvée', 404);

    const submissions = await Submission.findAll({
      where: {
        exam_id: exam.id,
        status: { [Op.in]: ['submitted', 'auto_submitted', 'graded'] },
      },
      include: [{
        model: User,
        as: 'student',
        attributes: ['id', 'first_name', 'last_name', 'email'],
      }],
      order: [['score_percentage', 'DESC']],
    });

    // Calculer les statistiques
    const scores = submissions.map(s => s.score_percentage || 0);
    const stats = {
      count: submissions.length,
      average: scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 0,
      highest: scores.length ? Math.max(...scores) : 0,
      lowest: scores.length ? Math.min(...scores) : 0,
      passingRate: exam.passing_score
        ? (scores.filter(s => s >= exam.passing_score).length / scores.length) * 100
        : null,
      distribution: {
        '0-20': scores.filter(s => s < 20).length,
        '20-40': scores.filter(s => s >= 20 && s < 40).length,
        '40-60': scores.filter(s => s >= 40 && s < 60).length,
        '60-80': scores.filter(s => s >= 60 && s < 80).length,
        '80-100': scores.filter(s => s >= 80).length,
      },
    };

    // Analyser les questions (quelles questions ont posé problème)
    const questionStats = exam.questions.map(q => {
      let correctCount = 0;
      let totalAnswered = 0;

      submissions.forEach(sub => {
        const answer = sub.answers[q.id];
        if (answer !== undefined) {
          totalAnswered++;
          const correctOptions = q.options.filter(o => o.is_correct).map(o => o.id);
          const isCorrect = Array.isArray(answer)
            ? answer.length === correctOptions.length && answer.every(a => correctOptions.includes(a))
            : correctOptions.includes(answer);
          if (isCorrect) correctCount++;
        }
      });

      return {
        questionId: q.id,
        questionText: q.question_text.substring(0, 80) + '...',
        correctRate: totalAnswered ? (correctCount / totalAnswered) * 100 : 0,
        totalAnswered,
      };
    });

    res.json({
      exam: {
        id: exam.id,
        title: exam.title,
        totalPoints: exam.total_points,
      },
      stats,
      questionStats,
      submissions: submissions.map((sub, rank) => ({
        rank: rank + 1,
        student: sub.student,
        score: sub.score,
        scorePercentage: sub.score_percentage,
        isPassing: sub.is_passing,
        timeSpent: sub.time_spent_seconds,
        submittedAt: sub.submitted_at,
        status: sub.status,
        tabSwitchCount: sub.tab_switch_count,
      })),
    });
  } catch (error) {
    next(error);
  }
};
