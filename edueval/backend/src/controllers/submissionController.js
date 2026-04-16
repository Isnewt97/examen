/**
 * Contrôleur des soumissions
 * Démarrage, sauvegarde auto, soumission finale, correction
 */

const { Op } = require('sequelize');
const { Exam, Question, Submission, User } = require('../models');
const { generateResultsPDF } = require('../services/pdfExportService');
const { getIO } = require('../services/socketService');
const { AppError } = require('../utils/errors');
const logger = require('../utils/logger');

/**
 * POST /api/submissions/start
 * Démarrer une session d'examen
 */
exports.startExam = async (req, res, next) => {
  try {
    const { examId } = req.body;

    const exam = await Exam.findOne({
      where: {
        id: examId,
        status: { [Op.in]: ['published', 'active'] },
      },
    });

    if (!exam) throw new AppError('Évaluation non trouvée ou non disponible', 404);

    // Vérifier les tentatives existantes
    const previousAttempts = await Submission.count({
      where: {
        exam_id: examId,
        student_id: req.user.userId,
        status: { [Op.in]: ['submitted', 'auto_submitted', 'graded'] },
      },
    });

    if (previousAttempts >= exam.max_attempts) {
      throw new AppError('Nombre maximum de tentatives atteint', 403);
    }

    // Vérifier si une session est déjà en cours
    const existing = await Submission.findOne({
      where: {
        exam_id: examId,
        student_id: req.user.userId,
        status: 'in_progress',
      },
    });

    if (existing) {
      // Reprendre la session existante
      const elapsed = Math.floor((new Date() - existing.started_at) / 1000);
      const remaining = Math.max(0, exam.duration_minutes * 60 - elapsed);

      if (remaining === 0) {
        // Session expirée → soumettre automatiquement
        await autoSubmitExpired(existing, exam);
        throw new AppError('Votre session a expiré', 403);
      }

      return res.json({
        submission: existing,
        remainingSeconds: remaining,
        message: 'Session reprise',
      });
    }

    // Créer la nouvelle soumission
    const submission = await Submission.create({
      exam_id: examId,
      student_id: req.user.userId,
      status: 'in_progress',
      answers: {},
      started_at: new Date(),
      attempt_number: previousAttempts + 1,
      ip_address: req.ip,
    });

    // Activer l'examen si premier étudiant
    if (exam.status === 'published') {
      await exam.update({ status: 'active' });
    }

    // Notifier le professeur via WebSocket
    const io = getIO();
    io.to(`exam:${examId}`).emit('exam:student_joined', {
      studentId: req.user.userId,
      submissionId: submission.id,
      timestamp: new Date(),
    });

    logger.info(`Examen démarré: student=${req.user.userId}, exam=${examId}`);

    res.status(201).json({
      submission: { id: submission.id, startedAt: submission.started_at },
      remainingSeconds: exam.duration_minutes * 60,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/submissions/:id/answers
 * Sauvegarder les réponses en cours (auto-save)
 */
exports.saveAnswers = async (req, res, next) => {
  try {
    const { answers, currentQuestion } = req.body;

    const submission = await Submission.findOne({
      where: {
        id: req.params.id,
        student_id: req.user.userId,
        status: 'in_progress',
      },
    });

    if (!submission) throw new AppError('Session non trouvée ou terminée', 404);

    // Vérifier si le temps n'est pas écoulé
    const exam = await Exam.findByPk(submission.exam_id);
    const elapsed = Math.floor((new Date() - submission.started_at) / 1000);
    const remaining = exam.duration_minutes * 60 - elapsed;

    if (remaining <= 0) {
      await autoSubmitExpired(submission, exam);
      return res.status(403).json({ error: 'Temps écoulé, copie soumise automatiquement' });
    }

    // Mettre à jour les réponses (merge avec existantes)
    const updatedAnswers = { ...submission.answers, ...answers };
    await submission.update({ answers: updatedAnswers });

    // Notifier le professeur de la progression
    const io = getIO();
    const progress = Object.keys(updatedAnswers).length;
    const total = await Question.count({ where: { exam_id: submission.exam_id } });

    io.to(`exam:${submission.exam_id}`).emit('exam:student_progress', {
      studentId: req.user.userId,
      submissionId: submission.id,
      progress,
      total,
      currentQuestion,
      remainingSeconds: remaining,
    });

    res.json({ saved: true, remainingSeconds: remaining });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/submissions/:id/submit
 * Soumission finale de la copie
 */
exports.submitExam = async (req, res, next) => {
  try {
    const { answers } = req.body;

    const submission = await Submission.findOne({
      where: {
        id: req.params.id,
        student_id: req.user.userId,
        status: 'in_progress',
      },
      include: [{
        model: Exam,
        as: 'exam',
        include: [{ model: Question, as: 'questions' }],
      }],
    });

    if (!submission) throw new AppError('Session non trouvée ou déjà soumise', 404);

    const finalAnswers = answers || submission.answers;
    const timeSpent = Math.floor((new Date() - submission.started_at) / 1000);

    // Corriger la copie
    const { score, scorePercentage, isPassing, detailedResults } = gradeSubmission(
      submission.exam.questions,
      finalAnswers,
      submission.exam.total_points,
      submission.exam.passing_score
    );

    await submission.update({
      status: 'submitted',
      answers: finalAnswers,
      score,
      score_percentage: scorePercentage,
      is_passing: isPassing,
      submitted_at: new Date(),
      time_spent_seconds: timeSpent,
    });

    // Notifier le professeur
    const io = getIO();
    io.to(`exam:${submission.exam_id}`).emit('exam:student_submitted', {
      studentId: req.user.userId,
      submissionId: submission.id,
      score,
      scorePercentage,
      timeSpent,
      timestamp: new Date(),
    });

    logger.info(`Copie soumise: ${submission.id}, score: ${scorePercentage}%`);

    // Préparer la réponse selon les options du prof
    const response = {
      message: 'Copie soumise avec succès',
      timeSpent,
    };

    if (submission.exam.show_score_to_student) {
      response.score = score;
      response.scorePercentage = scorePercentage;
      response.isPassing = isPassing;
      response.totalPoints = submission.exam.total_points;
      response.detailedResults = detailedResults;
    }

    res.json(response);
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/submissions/:id/log-activity
 * Logger une activité suspecte (anti-triche)
 */
exports.logSuspiciousActivity = async (req, res, next) => {
  try {
    const { type, details } = req.body;

    const submission = await Submission.findOne({
      where: {
        id: req.params.id,
        student_id: req.user.userId,
        status: 'in_progress',
      },
    });

    if (!submission) return res.json({ logged: false });

    const activity = { type, details, timestamp: new Date() };
    const activities = [...(submission.suspicious_activities || []), activity];

    const updates = { suspicious_activities: activities };

    // Incrémenter le compteur de changements d'onglet
    if (type === 'tab_switch') {
      updates.tab_switch_count = (submission.tab_switch_count || 0) + 1;
    }

    await submission.update(updates);

    // Notifier le professeur si anti-triche activé
    const exam = await Exam.findByPk(submission.exam_id);
    if (exam.anti_cheat_enabled) {
      const io = getIO();
      io.to(`exam:${submission.exam_id}`).emit('exam:suspicious_activity', {
        studentId: req.user.userId,
        submissionId: submission.id,
        activity,
        totalTabSwitches: updates.tab_switch_count || submission.tab_switch_count,
      });

      // Forcer soumission si trop de changements d'onglets
      if (type === 'tab_switch' && updates.tab_switch_count > exam.max_tab_switches) {
        await autoSubmitExpired(submission, exam, 'anti_cheat');
        return res.json({
          logged: true,
          forced_submit: true,
          message: 'Trop de changements d\'onglet. Copie soumise automatiquement.',
        });
      }
    }

    res.json({ logged: true });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/submissions/exam/:examId/live
 * Suivi en temps réel (pour le professeur)
 */
exports.getLiveStatus = async (req, res, next) => {
  try {
    const exam = await Exam.findOne({
      where: { id: req.params.examId, professor_id: req.user.userId },
    });

    if (!exam) throw new AppError('Évaluation non trouvée', 404);

    const submissions = await Submission.findAll({
      where: { exam_id: req.params.examId },
      include: [{
        model: User,
        as: 'student',
        attributes: ['id', 'first_name', 'last_name', 'email'],
      }],
      order: [['started_at', 'ASC']],
    });

    const totalQuestions = await Question.count({ where: { exam_id: req.params.examId } });

    const liveData = submissions.map(sub => {
      const elapsed = Math.floor((new Date() - sub.started_at) / 1000);
      const remaining = Math.max(0, exam.duration_minutes * 60 - elapsed);
      const answeredCount = Object.keys(sub.answers || {}).length;

      return {
        studentId: sub.student_id,
        student: sub.student,
        submissionId: sub.id,
        status: sub.status,
        progress: Math.round((answeredCount / totalQuestions) * 100),
        answeredCount,
        totalQuestions,
        remainingSeconds: sub.status === 'in_progress' ? remaining : 0,
        startedAt: sub.started_at,
        submittedAt: sub.submitted_at,
        score: sub.score_percentage,
        tabSwitchCount: sub.tab_switch_count,
        suspicious: sub.suspicious_activities?.length > 0,
      };
    });

    res.json({
      exam: {
        id: exam.id,
        title: exam.title,
        status: exam.status,
        durationMinutes: exam.duration_minutes,
      },
      liveData,
      summary: {
        total: submissions.length,
        inProgress: submissions.filter(s => s.status === 'in_progress').length,
        submitted: submissions.filter(s => ['submitted', 'auto_submitted'].includes(s.status)).length,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/submissions/:id/export
 * Export PDF des résultats
 */
exports.exportResultsPDF = async (req, res, next) => {
  try {
    const exam = await Exam.findOne({
      where: { id: req.params.examId, professor_id: req.user.userId },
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
        attributes: ['first_name', 'last_name', 'email'],
      }],
      order: [['score_percentage', 'DESC']],
    });

    const professor = await User.findByPk(req.user.userId);

    // Générer le PDF
    const pdfBuffer = await generateResultsPDF({
      exam,
      submissions,
      professor,
      exportHeader: exam.export_header,
    });

    const filename = `resultats_${exam.title.replace(/[^a-z0-9]/gi, '_')}_${Date.now()}.pdf`;

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(pdfBuffer);
  } catch (error) {
    next(error);
  }
};

// ─── Helpers privés ────────────────────────────────────────────

/**
 * Corrige une copie et calcule le score
 */
function gradeSubmission(questions, answers, totalPoints, passingScore) {
  let score = 0;
  const detailedResults = [];

  questions.forEach(q => {
    const studentAnswer = answers[q.id];
    const correctOptions = q.options.filter(o => o.is_correct).map(o => o.id);

    let isCorrect = false;
    if (studentAnswer !== undefined && studentAnswer !== null) {
      const studentAnswerArr = Array.isArray(studentAnswer) ? studentAnswer : [studentAnswer];
      isCorrect =
        studentAnswerArr.length === correctOptions.length &&
        studentAnswerArr.every(a => correctOptions.includes(a)) &&
        correctOptions.every(c => studentAnswerArr.includes(c));
    }

    if (isCorrect) score += q.points;

    detailedResults.push({
      questionId: q.id,
      questionText: q.question_text,
      studentAnswer: studentAnswer,
      correctAnswer: correctOptions,
      isCorrect,
      points: isCorrect ? q.points : 0,
      maxPoints: q.points,
      explanation: q.explanation,
    });
  });

  const scorePercentage = totalPoints > 0 ? Math.round((score / totalPoints) * 100 * 10) / 10 : 0;
  const isPassing = passingScore ? scorePercentage >= passingScore : null;

  return { score, scorePercentage, isPassing, detailedResults };
}

/**
 * Soumet automatiquement une copie expirée
 */
async function autoSubmitExpired(submission, exam, reason = 'time_expired') {
  const questions = await Question.findAll({ where: { exam_id: submission.exam_id } });
  const timeSpent = Math.floor((new Date() - submission.started_at) / 1000);

  const { score, scorePercentage, isPassing } = gradeSubmission(
    questions,
    submission.answers,
    exam.total_points,
    exam.passing_score
  );

  await submission.update({
    status: 'auto_submitted',
    score,
    score_percentage: scorePercentage,
    is_passing: isPassing,
    submitted_at: new Date(),
    time_spent_seconds: timeSpent,
    suspicious_activities: [
      ...(submission.suspicious_activities || []),
      { type: reason, timestamp: new Date() },
    ],
  });

  // Notifier le professeur
  try {
    const io = getIO();
    io.to(`exam:${submission.exam_id}`).emit('exam:student_submitted', {
      studentId: submission.student_id,
      submissionId: submission.id,
      autoSubmitted: true,
      reason,
    });
  } catch (e) {
    logger.error('Socket notification error:', e);
  }
}
