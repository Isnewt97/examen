/**
 * Modèles Sequelize — EduEval
 * Définition de tous les modèles de la base de données
 */

const { DataTypes, Model } = require('sequelize');
const { sequelize } = require('../config/database');
const bcrypt = require('bcryptjs');

// ══════════════════════════════════════════════════════════════
// MODÈLE USER
// ══════════════════════════════════════════════════════════════
class User extends Model {
  /**
   * Vérifie un mot de passe en clair contre le hash stocké
   */
  async validatePassword(password) {
    return bcrypt.compare(password, this.password_hash);
  }

  /**
   * Retourne le profil public (sans données sensibles)
   */
  toPublicJSON() {
    return {
      id: this.id,
      firstName: this.first_name,
      lastName: this.last_name,
      email: this.email,
      role: this.role,
      institution: this.institution,
      avatarUrl: this.avatar_url,
      createdAt: this.created_at,
    };
  }
}

User.init({
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  first_name: {
    type: DataTypes.STRING(100),
    allowNull: false,
    validate: { len: [2, 100] },
  },
  last_name: {
    type: DataTypes.STRING(100),
    allowNull: false,
    validate: { len: [2, 100] },
  },
  email: {
    type: DataTypes.STRING(255),
    allowNull: false,
    unique: true,
    validate: { isEmail: true },
  },
  password_hash: {
    type: DataTypes.STRING(255),
    allowNull: false,
  },
  role: {
    type: DataTypes.ENUM('professor', 'student', 'admin'),
    defaultValue: 'student',
    allowNull: false,
  },
  institution: {
    type: DataTypes.STRING(255),
    allowNull: true,
  },
  avatar_url: {
    type: DataTypes.STRING(500),
    allowNull: true,
  },
  is_active: {
    type: DataTypes.BOOLEAN,
    defaultValue: true,
  },
  last_login_at: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  failed_login_attempts: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  locked_until: {
    type: DataTypes.DATE,
    allowNull: true,
  },
}, {
  sequelize,
  modelName: 'User',
  tableName: 'users',
  hooks: {
    // Hash automatique du mot de passe avant sauvegarde
    beforeCreate: async (user) => {
      if (user.password_hash) {
        user.password_hash = await bcrypt.hash(user.password_hash, 12);
      }
    },
    beforeUpdate: async (user) => {
      if (user.changed('password_hash')) {
        user.password_hash = await bcrypt.hash(user.password_hash, 12);
      }
    },
  },
  indexes: [
    { unique: true, fields: ['email'] },
    { fields: ['role'] },
  ],
});

// ══════════════════════════════════════════════════════════════
// MODÈLE EXAM
// ══════════════════════════════════════════════════════════════
class Exam extends Model {}

Exam.init({
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  professor_id: {
    type: DataTypes.UUID,
    allowNull: false,
    references: { model: 'users', key: 'id' },
  },
  title: {
    type: DataTypes.STRING(255),
    allowNull: false,
    validate: { len: [3, 255] },
  },
  description: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  subject: {
    type: DataTypes.STRING(100),
    allowNull: true,
  },
  duration_minutes: {
    type: DataTypes.INTEGER,
    allowNull: false,
    validate: { min: 1, max: 480 },
  },
  access_code: {
    type: DataTypes.STRING(20),
    allowNull: true,
    unique: true,
  },
  status: {
    type: DataTypes.ENUM('draft', 'published', 'active', 'closed', 'archived'),
    defaultValue: 'draft',
  },
  // Options de l'examen
  show_score_to_student: {
    type: DataTypes.BOOLEAN,
    defaultValue: true,
  },
  randomize_questions: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
  },
  randomize_answers: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
  },
  allow_review: {
    type: DataTypes.BOOLEAN,
    defaultValue: true,
    comment: 'Permet aux étudiants de revenir sur leurs réponses',
  },
  max_attempts: {
    type: DataTypes.INTEGER,
    defaultValue: 1,
  },
  passing_score: {
    type: DataTypes.FLOAT,
    allowNull: true,
    comment: 'Note minimale pour réussir (0-100)',
  },
  // Anti-triche
  anti_cheat_enabled: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
  },
  max_tab_switches: {
    type: DataTypes.INTEGER,
    defaultValue: 3,
    comment: 'Nombre max de changements d\'onglet tolérés',
  },
  // Dates de disponibilité
  starts_at: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  ends_at: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  // Fichier source
  source_pdf_path: {
    type: DataTypes.STRING(500),
    allowNull: true,
  },
  // Métadonnées export
  export_header: {
    type: DataTypes.JSONB,
    defaultValue: {},
    comment: 'Données personnalisées pour l\'en-tête PDF d\'export',
  },
  total_points: {
    type: DataTypes.FLOAT,
    defaultValue: 0,
    comment: 'Calculé automatiquement',
  },
  published_at: {
    type: DataTypes.DATE,
    allowNull: true,
  },
}, {
  sequelize,
  modelName: 'Exam',
  tableName: 'exams',
  indexes: [
    { unique: true, fields: ['access_code'] },
    { fields: ['professor_id'] },
    { fields: ['status'] },
    { fields: ['starts_at', 'ends_at'] },
  ],
});

// ══════════════════════════════════════════════════════════════
// MODÈLE QUESTION
// ══════════════════════════════════════════════════════════════
class Question extends Model {}

Question.init({
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  exam_id: {
    type: DataTypes.UUID,
    allowNull: false,
    references: { model: 'exams', key: 'id' },
    onDelete: 'CASCADE',
  },
  question_text: {
    type: DataTypes.TEXT,
    allowNull: false,
  },
  question_type: {
    type: DataTypes.ENUM('single_choice', 'multiple_choice', 'true_false'),
    defaultValue: 'single_choice',
  },
  options: {
    type: DataTypes.JSONB,
    allowNull: false,
    comment: 'Array d\'objets {id, text, is_correct}',
    validate: {
      isValidOptions(value) {
        if (!Array.isArray(value) || value.length < 2) {
          throw new Error('Au moins 2 options requises');
        }
        if (!value.some(opt => opt.is_correct)) {
          throw new Error('Au moins une réponse correcte requise');
        }
      },
    },
  },
  points: {
    type: DataTypes.FLOAT,
    defaultValue: 1,
    validate: { min: 0.5 },
  },
  explanation: {
    type: DataTypes.TEXT,
    allowNull: true,
    comment: 'Explication affichée après correction',
  },
  order_index: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  image_url: {
    type: DataTypes.STRING(500),
    allowNull: true,
  },
}, {
  sequelize,
  modelName: 'Question',
  tableName: 'questions',
  indexes: [
    { fields: ['exam_id'] },
    { fields: ['exam_id', 'order_index'] },
  ],
});

// ══════════════════════════════════════════════════════════════
// MODÈLE SUBMISSION (Copie d'examen)
// ══════════════════════════════════════════════════════════════
class Submission extends Model {}

Submission.init({
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  exam_id: {
    type: DataTypes.UUID,
    allowNull: false,
    references: { model: 'exams', key: 'id' },
  },
  student_id: {
    type: DataTypes.UUID,
    allowNull: false,
    references: { model: 'users', key: 'id' },
  },
  status: {
    type: DataTypes.ENUM('in_progress', 'submitted', 'auto_submitted', 'graded'),
    defaultValue: 'in_progress',
  },
  answers: {
    type: DataTypes.JSONB,
    defaultValue: {},
    comment: 'Map questionId -> [selectedOptionIds]',
  },
  score: {
    type: DataTypes.FLOAT,
    allowNull: true,
    comment: 'Score brut obtenu',
  },
  score_percentage: {
    type: DataTypes.FLOAT,
    allowNull: true,
  },
  is_passing: {
    type: DataTypes.BOOLEAN,
    allowNull: true,
  },
  started_at: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW,
  },
  submitted_at: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  time_spent_seconds: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  // Anti-triche
  tab_switch_count: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  suspicious_activities: {
    type: DataTypes.JSONB,
    defaultValue: [],
    comment: 'Log des activités suspectes [{type, timestamp, details}]',
  },
  ip_address: {
    type: DataTypes.STRING(45),
    allowNull: true,
  },
  attempt_number: {
    type: DataTypes.INTEGER,
    defaultValue: 1,
  },
}, {
  sequelize,
  modelName: 'Submission',
  tableName: 'submissions',
  indexes: [
    { fields: ['exam_id'] },
    { fields: ['student_id'] },
    { fields: ['exam_id', 'student_id'] },
    { fields: ['status'] },
  ],
});

// ══════════════════════════════════════════════════════════════
// MODÈLE REFRESH TOKEN
// ══════════════════════════════════════════════════════════════
class RefreshToken extends Model {}

RefreshToken.init({
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  user_id: {
    type: DataTypes.UUID,
    allowNull: false,
    references: { model: 'users', key: 'id' },
    onDelete: 'CASCADE',
  },
  token: {
    type: DataTypes.STRING(512),
    allowNull: false,
    unique: true,
  },
  expires_at: {
    type: DataTypes.DATE,
    allowNull: false,
  },
  is_revoked: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
  },
  device_info: {
    type: DataTypes.STRING(500),
    allowNull: true,
  },
}, {
  sequelize,
  modelName: 'RefreshToken',
  tableName: 'refresh_tokens',
  indexes: [
    { fields: ['user_id'] },
    { unique: true, fields: ['token'] },
  ],
});

// ══════════════════════════════════════════════════════════════
// ASSOCIATIONS
// ══════════════════════════════════════════════════════════════

// User -> Exams (Professor)
User.hasMany(Exam, { foreignKey: 'professor_id', as: 'createdExams' });
Exam.belongsTo(User, { foreignKey: 'professor_id', as: 'professor' });

// Exam -> Questions
Exam.hasMany(Question, { foreignKey: 'exam_id', as: 'questions', onDelete: 'CASCADE' });
Question.belongsTo(Exam, { foreignKey: 'exam_id', as: 'exam' });

// Exam -> Submissions
Exam.hasMany(Submission, { foreignKey: 'exam_id', as: 'submissions' });
Submission.belongsTo(Exam, { foreignKey: 'exam_id', as: 'exam' });

// User -> Submissions (Student)
User.hasMany(Submission, { foreignKey: 'student_id', as: 'submissions' });
Submission.belongsTo(User, { foreignKey: 'student_id', as: 'student' });

// User -> RefreshTokens
User.hasMany(RefreshToken, { foreignKey: 'user_id', as: 'refreshTokens' });
RefreshToken.belongsTo(User, { foreignKey: 'user_id' });

// Sync avec la DB (en développement seulement)
async function syncModels() {
  if (process.env.NODE_ENV === 'development' && process.env.DB_SYNC === 'true') {
    await sequelize.sync({ alter: true });
  }
}

module.exports = {
  User,
  Exam,
  Question,
  Submission,
  RefreshToken,
  syncModels,
};
