/**
 * Service d'extraction de texte depuis un PDF
 */
const pdfParse = require('pdf-parse');
const fs = require('fs').promises;
const logger = require('../utils/logger');

/**
 * Extrait le texte brut d'un fichier PDF
 * @param {string} filePath - Chemin absolu vers le PDF
 * @returns {string} - Texte extrait et nettoyé
 */
async function parsePDF(filePath) {
  try {
    const dataBuffer = await fs.readFile(filePath);
    const data = await pdfParse(dataBuffer, {
      // Limite à 50 pages max pour la perf
      max: 50,
    });

    let text = data.text || '';

    // Nettoyage : supprimer espaces multiples, lignes vides excessives
    text = text
      .replace(/\r\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .replace(/[ \t]{2,}/g, ' ')
      .trim();

    logger.info(`PDF parsé: ${data.numpages} pages, ${text.length} caractères`);
    return text;
  } catch (error) {
    logger.error('Erreur parsing PDF:', error.message);
    throw new Error(`Impossible de lire le PDF: ${error.message}`);
  }
}

module.exports = { parsePDF };
