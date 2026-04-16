// backend/src/config/seed.js
// Script de données de démonstration
// Exécuter avec: node src/config/seed.js

require('dotenv').config();
const bcrypt = require('bcryptjs');
const { sequelize } = require('./database');
const { User, Exam, Question, Submission } = require('../models');

async function seed() {
  try {
    await sequelize.authenticate();
    await sequelize.sync({ force: true }); // ATTENTION: efface tout

    console.log('🌱 Insertion des données de démonstration...');

    // ── Utilisateurs ─────────────────────────────────────────
    const profHash = await bcrypt.hash('Demo1234!', 12);
    const studHash = await bcrypt.hash('Demo1234!', 12);

    const professor = await User.create({
      first_name: 'Marie', last_name: 'Dubois', email: 'prof@demo.com',
      password_hash: profHash, role: 'professor', institution: 'Université Paris-Saclay',
    });

    const students = await User.bulkCreate([
      { first_name: 'Alice', last_name: 'Martin', email: 'etudiant@demo.com', password_hash: studHash, role: 'student' },
      { first_name: 'Bob', last_name: 'Dupont', email: 'bob@demo.com', password_hash: studHash, role: 'student' },
      { first_name: 'Clara', last_name: 'Bernard', email: 'clara@demo.com', password_hash: studHash, role: 'student' },
    ]);

    // ── Examen 1 — Publié avec résultats ─────────────────────
    const exam1 = await Exam.create({
      professor_id: professor.id,
      title: 'Mathématiques — Algèbre Linéaire',
      description: 'Évaluation portant sur les espaces vectoriels, matrices et déterminants.',
      subject: 'Mathématiques',
      duration_minutes: 90,
      access_code: 'MATH-2024-DEMO',
      status: 'closed',
      show_score_to_student: true,
      passing_score: 50,
      total_points: 5,
      published_at: new Date(),
    });

    const q1 = await Question.bulkCreate([
      {
        exam_id: exam1.id, question_text: 'Quelle est la dimension de l\'espace vectoriel R³ ?',
        question_type: 'single_choice', points: 1, order_index: 0,
        options: [
          { id: 'a1', text: '2', is_correct: false },
          { id: 'a2', text: '3', is_correct: true },
          { id: 'a3', text: '4', is_correct: false },
          { id: 'a4', text: '1', is_correct: false },
        ],
        explanation: 'R³ est l\'espace des triplets (x,y,z), sa dimension est 3.',
      },
      {
        exam_id: exam1.id, question_text: 'Une matrice carrée est inversible si et seulement si son déterminant est :',
        question_type: 'single_choice', points: 1, order_index: 1,
        options: [
          { id: 'b1', text: 'Positif', is_correct: false },
          { id: 'b2', text: 'Non nul', is_correct: true },
          { id: 'b3', text: 'Égal à 1', is_correct: false },
          { id: 'b4', text: 'Négatif', is_correct: false },
        ],
        explanation: 'Une matrice est inversible ⟺ son déterminant ≠ 0.',
      },
      {
        exam_id: exam1.id, question_text: 'Lesquels de ces ensembles sont des espaces vectoriels sur R ?',
        question_type: 'multiple_choice', points: 2, order_index: 2,
        options: [
          { id: 'c1', text: 'L\'ensemble des polynômes de degré ≤ n', is_correct: true },
          { id: 'c2', text: 'L\'ensemble des entiers naturels', is_correct: false },
          { id: 'c3', text: 'L\'ensemble des matrices 2×2 réelles', is_correct: true },
          { id: 'c4', text: 'L\'ensemble {0}', is_correct: true },
        ],
      },
      {
        exam_id: exam1.id, question_text: 'Le rang d\'une matrice nulle est :',
        question_type: 'single_choice', points: 1, order_index: 3,
        options: [
          { id: 'd1', text: '0', is_correct: true },
          { id: 'd2', text: '1', is_correct: false },
          { id: 'd3', text: 'Indéfini', is_correct: false },
          { id: 'd4', text: 'Infini', is_correct: false },
        ],
      },
    ]);

    // Soumettre des copies de démonstration
    await Submission.bulkCreate([
      {
        exam_id: exam1.id, student_id: students[0].id, status: 'graded',
        answers: { [q1[0].id]: 'a2', [q1[1].id]: 'b2', [q1[2].id]: ['c1', 'c3'], [q1[3].id]: 'd1' },
        score: 5, score_percentage: 100, is_passing: true,
        started_at: new Date(Date.now() - 3600000), submitted_at: new Date(Date.now() - 1800000),
        time_spent_seconds: 1800,
      },
      {
        exam_id: exam1.id, student_id: students[1].id, status: 'graded',
        answers: { [q1[0].id]: 'a2', [q1[1].id]: 'b1', [q1[2].id]: ['c1'], [q1[3].id]: 'd1' },
        score: 2, score_percentage: 40, is_passing: false,
        started_at: new Date(Date.now() - 3600000), submitted_at: new Date(Date.now() - 2400000),
        time_spent_seconds: 1200, tab_switch_count: 2,
      },
      {
        exam_id: exam1.id, student_id: students[2].id, status: 'graded',
        answers: { [q1[0].id]: 'a2', [q1[1].id]: 'b2', [q1[2].id]: ['c1'], [q1[3].id]: 'd1' },
        score: 3, score_percentage: 60, is_passing: true,
        started_at: new Date(Date.now() - 3600000), submitted_at: new Date(Date.now() - 2100000),
        time_spent_seconds: 1500,
      },
    ]);

    // ── Examen 2 — Brouillon ──────────────────────────────────
    const exam2 = await Exam.create({
      professor_id: professor.id,
      title: 'Introduction à Python', subject: 'Informatique',
      duration_minutes: 60, status: 'draft', total_points: 0,
    });

    console.log('✅ Données de démo insérées avec succès !');
    console.log('');
    console.log('🔑 Comptes de démonstration :');
    console.log('  Professeur : prof@demo.com / Demo1234!');
    console.log('  Étudiant   : etudiant@demo.com / Demo1234!');
    console.log('');
    console.log(`📝 Code d'examen de démo : MATH-2024-DEMO`);

    await sequelize.close();
  } catch (error) {
    console.error('❌ Erreur seed:', error);
    process.exit(1);
  }
}

seed();
