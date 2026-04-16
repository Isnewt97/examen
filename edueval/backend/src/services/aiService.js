/**
 * Service IA — Génération de QCM depuis un PDF
 * Utilise l'API OpenAI GPT-4o pour analyser le contenu et créer des questions
 */

const OpenAI = require('openai');
const logger = require('../utils/logger');

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

/**
 * Génère des questions QCM à partir du texte d'un PDF
 *
 * @param {string} pdfText - Texte extrait du PDF
 * @param {object} options - Options de génération
 * @returns {Array} - Liste de questions formatées
 */
async function generateQCMFromPDF(pdfText, options = {}) {
  const {
    numQuestions = 10,
    difficulty = 'medium',
    language = 'fr',
    examTitle = '',
    subject = '',
  } = options;

  // Tronquer le texte si trop long (limite de tokens)
  const maxTextLength = 12000;
  const truncatedText = pdfText.length > maxTextLength
    ? pdfText.substring(0, maxTextLength) + '\n...[texte tronqué]'
    : pdfText;

  const difficultyInstructions = {
    easy: 'Les questions doivent être simples, avec des réponses évidentes pour un étudiant ayant lu le cours.',
    medium: 'Les questions doivent tester la compréhension et nécessitent une bonne connaissance du cours.',
    hard: 'Les questions doivent être complexes, nécessitant analyse et synthèse des concepts.',
  };

  const systemPrompt = `Tu es un expert en création d'évaluations pédagogiques. 
Tu dois créer des QCM de haute qualité à partir du contenu fourni.
Réponds UNIQUEMENT avec un JSON valide, sans markdown, sans backticks.`;

  const userPrompt = `Crée ${numQuestions} questions QCM en ${language} basées sur ce contenu.

SUJET: ${subject || examTitle || 'Général'}
DIFFICULTÉ: ${difficultyInstructions[difficulty] || difficultyInstructions.medium}

CONTENU:
${truncatedText}

INSTRUCTIONS:
- Chaque question doit avoir exactement 4 options (A, B, C, D)
- Au moins une réponse correcte par question
- Les mauvaises réponses (distracteurs) doivent être plausibles
- Ajoute une brève explication pour la bonne réponse
- Les questions doivent couvrir différents aspects du contenu
- Évite les questions triviales ou trop similaires

FORMAT JSON REQUIS (array de questions):
[
  {
    "question": "Texte de la question ?",
    "type": "single_choice",
    "options": [
      {"id": "opt_1", "text": "Option A", "is_correct": true},
      {"id": "opt_2", "text": "Option B", "is_correct": false},
      {"id": "opt_3", "text": "Option C", "is_correct": false},
      {"id": "opt_4", "text": "Option D", "is_correct": false}
    ],
    "points": 1,
    "explanation": "Explication courte de la bonne réponse"
  }
]

Génère exactement ${numQuestions} questions. Réponds UNIQUEMENT avec le JSON.`;

  try {
    logger.info(`Génération QCM: ${numQuestions} questions, difficulté: ${difficulty}`);

    const response = await openai.chat.completions.create({
      model: 'gpt-4o',
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.7,
      max_tokens: 4000,
      response_format: { type: 'json_object' },
    });

    const content = response.choices[0]?.message?.content;
    if (!content) throw new Error('Réponse vide de l\'API OpenAI');

    // Parser le JSON
    let parsed;
    try {
      parsed = JSON.parse(content);
    } catch (e) {
      // Tenter d'extraire un array JSON du contenu
      const match = content.match(/\[[\s\S]*\]/);
      if (match) {
        parsed = JSON.parse(match[0]);
      } else {
        throw new Error('Format JSON invalide reçu de l\'IA');
      }
    }

    // Normaliser : si l'IA a retourné un objet avec une clé, extraire l'array
    const questions = Array.isArray(parsed) ? parsed : (parsed.questions || Object.values(parsed)[0]);

    if (!Array.isArray(questions)) {
      throw new Error('Format de questions invalide');
    }

    // Valider et nettoyer chaque question
    const validated = questions
      .filter(q => q.question && q.options && q.options.length >= 2)
      .map((q, idx) => ({
        question: String(q.question).trim(),
        type: q.type || 'single_choice',
        options: q.options.map((opt, i) => ({
          id: opt.id || `opt_${idx + 1}_${i + 1}`,
          text: String(opt.text).trim(),
          is_correct: Boolean(opt.is_correct),
        })),
        points: parseFloat(q.points) || 1,
        explanation: q.explanation ? String(q.explanation).trim() : null,
      }))
      // S'assurer qu'il y a au moins une bonne réponse
      .filter(q => q.options.some(o => o.is_correct));

    if (validated.length === 0) {
      throw new Error('Aucune question valide générée');
    }

    logger.info(`QCM généré: ${validated.length}/${numQuestions} questions valides`);

    return validated;

  } catch (error) {
    logger.error('Erreur génération QCM:', error.message);

    // Fallback: retourner des questions génériques si l'IA échoue
    if (process.env.NODE_ENV === 'development') {
      return generateFallbackQuestions(numQuestions, pdfText.substring(0, 500));
    }

    throw new Error(`Génération QCM échouée: ${error.message}`);
  }
}

/**
 * Questions de fallback pour le développement sans clé OpenAI
 */
function generateFallbackQuestions(count, contextHint = '') {
  logger.warn('Utilisation de questions de fallback (mode développement)');

  return Array.from({ length: Math.min(count, 5) }, (_, i) => ({
    question: `Question ${i + 1}: Quelle est la bonne réponse concernant ce sujet ?`,
    type: 'single_choice',
    options: [
      { id: `opt_${i}_1`, text: 'Réponse A (correcte)', is_correct: true },
      { id: `opt_${i}_2`, text: 'Réponse B (incorrecte)', is_correct: false },
      { id: `opt_${i}_3`, text: 'Réponse C (incorrecte)', is_correct: false },
      { id: `opt_${i}_4`, text: 'Réponse D (incorrecte)', is_correct: false },
    ],
    points: 1,
    explanation: 'Ceci est une question générée automatiquement pour le développement.',
  }));
}

module.exports = { generateQCMFromPDF };
