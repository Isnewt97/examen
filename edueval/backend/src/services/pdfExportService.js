/**
 * Service d'export PDF des résultats
 * Génère un PDF professionnel avec en-tête personnalisable
 */

const PDFDocument = require('pdfkit');

/**
 * Génère un PDF complet avec les résultats d'un examen
 */
async function generateResultsPDF({ exam, submissions, professor, exportHeader = {} }) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    const doc = new PDFDocument({
      size: 'A4',
      margins: { top: 60, bottom: 60, left: 60, right: 60 },
      info: {
        Title: `Résultats - ${exam.title}`,
        Author: `${professor.first_name} ${professor.last_name}`,
        CreationDate: new Date(),
      },
    });

    doc.on('data', chunk => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const colors = {
      primary: '#1E40AF',
      secondary: '#3B82F6',
      success: '#10B981',
      danger: '#EF4444',
      warning: '#F59E0B',
      gray: '#6B7280',
      lightGray: '#F3F4F6',
      border: '#E5E7EB',
      text: '#111827',
    };

    const pageWidth = doc.page.width - 120; // Marges

    // ─── EN-TÊTE PERSONNALISÉ ──────────────────────────────────
    drawHeader(doc, exam, professor, exportHeader, colors, pageWidth);

    // ─── INFORMATIONS GÉNÉRALES ───────────────────────────────
    doc.moveDown(2);
    drawExamInfo(doc, exam, submissions, colors, pageWidth);

    // ─── STATISTIQUES ─────────────────────────────────────────
    doc.moveDown(1.5);
    drawStatistics(doc, submissions, exam, colors, pageWidth);

    // ─── TABLEAU DES RÉSULTATS ────────────────────────────────
    doc.moveDown(1.5);
    drawResultsTable(doc, submissions, exam, colors, pageWidth);

    // ─── PIED DE PAGE ─────────────────────────────────────────
    drawFooter(doc, colors);

    doc.end();
  });
}

function drawHeader(doc, exam, professor, exportHeader, colors, pageWidth) {
  // Fond coloré pour l'en-tête
  doc.rect(60, 40, pageWidth, 80).fill(colors.primary);

  // Titre de l'institution
  const institution = exportHeader.institution || professor.institution || 'Établissement';
  doc.fontSize(10).fillColor('white').font('Helvetica')
    .text(institution.toUpperCase(), 70, 52, { width: pageWidth - 20 });

  // Titre de l'examen
  doc.fontSize(18).fillColor('white').font('Helvetica-Bold')
    .text(exam.title, 70, 68, { width: pageWidth - 20 });

  // Badge "RÉSULTATS OFFICIELS"
  doc.rect(pageWidth - 40, 48, 90, 22).fill(colors.secondary);
  doc.fontSize(8).fillColor('white').font('Helvetica-Bold')
    .text('RÉSULTATS OFFICIELS', pageWidth - 38, 55, { width: 88, align: 'center' });

  // Retour à la couleur normale
  doc.fillColor(colors.text);
  doc.y = 130;
}

function drawExamInfo(doc, exam, submissions, colors, pageWidth) {
  doc.fontSize(12).fillColor(colors.primary).font('Helvetica-Bold')
    .text('INFORMATIONS DE L\'ÉVALUATION', 60);
  doc.moveDown(0.5);

  const info = [
    ['Matière', exam.subject || 'Non spécifiée'],
    ['Durée', `${exam.duration_minutes} minutes`],
    ['Nombre de questions', exam.questions?.length || '—'],
    ['Total des points', exam.total_points || '—'],
    ['Date d\'export', new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' })],
    ['Nombre de copies', submissions.length],
  ];

  const colWidth = (pageWidth - 10) / 2;
  let xLeft = 60, xRight = 60 + colWidth + 10;
  let y = doc.y;

  info.forEach((item, idx) => {
    const x = idx % 2 === 0 ? xLeft : xRight;
    if (idx % 2 === 0 && idx > 0) y = doc.y;

    doc.fontSize(9).fillColor(colors.gray).font('Helvetica')
      .text(item[0] + ':', x, y, { width: colWidth / 2 - 5, continued: true });
    doc.fillColor(colors.text).font('Helvetica-Bold')
      .text(String(item[1]), { width: colWidth / 2 });

    if (idx % 2 === 0) doc.y = y + 16;
    else doc.y = y + 16;
  });
}

function drawStatistics(doc, submissions, exam, colors, pageWidth) {
  const scores = submissions.map(s => s.score_percentage || 0);
  if (scores.length === 0) return;

  const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
  const max = Math.max(...scores);
  const min = Math.min(...scores);
  const passing = exam.passing_score
    ? scores.filter(s => s >= exam.passing_score).length
    : null;

  doc.fontSize(12).fillColor(colors.primary).font('Helvetica-Bold')
    .text('STATISTIQUES', 60);
  doc.moveDown(0.5);

  const stats = [
    { label: 'Moyenne', value: `${avg.toFixed(1)}%`, color: colors.secondary },
    { label: 'Meilleur score', value: `${max.toFixed(1)}%`, color: colors.success },
    { label: 'Score le plus bas', value: `${min.toFixed(1)}%`, color: colors.danger },
    ...(passing !== null ? [{ label: 'Taux de réussite', value: `${Math.round((passing / scores.length) * 100)}%`, color: colors.warning }] : []),
  ];

  const statWidth = (pageWidth - (stats.length - 1) * 10) / stats.length;
  let x = 60;

  stats.forEach(stat => {
    // Boîte
    doc.rect(x, doc.y, statWidth, 48).fillAndStroke(colors.lightGray, colors.border);

    // Valeur
    doc.fontSize(20).fillColor(stat.color).font('Helvetica-Bold')
      .text(stat.value, x + 5, doc.y + 4, { width: statWidth - 10, align: 'center' });

    // Label
    doc.fontSize(8).fillColor(colors.gray).font('Helvetica')
      .text(stat.label, x + 5, doc.y + 28, { width: statWidth - 10, align: 'center' });

    x += statWidth + 10;
  });

  doc.y += 55;
}

function drawResultsTable(doc, submissions, exam, colors, pageWidth) {
  doc.fontSize(12).fillColor(colors.primary).font('Helvetica-Bold')
    .text('CLASSEMENT DES ÉTUDIANTS', 60);
  doc.moveDown(0.5);

  const cols = { rank: 35, name: 180, email: 170, score: 60, time: 60, status: 80 };
  const headers = ['#', 'Nom', 'Email', 'Score', 'Temps', 'Statut'];

  // En-tête du tableau
  doc.rect(60, doc.y, pageWidth, 20).fill(colors.primary);
  let x = 65;
  let headerY = doc.y + 5;

  headers.forEach((h, i) => {
    const w = Object.values(cols)[i];
    doc.fontSize(9).fillColor('white').font('Helvetica-Bold').text(h, x, headerY, { width: w - 5 });
    x += w;
  });

  doc.y = headerY + 20;

  // Lignes
  submissions.forEach((sub, idx) => {
    if (doc.y > 720) {
      doc.addPage();
      doc.y = 60;
    }

    const rowY = doc.y;
    const bgColor = idx % 2 === 0 ? 'white' : colors.lightGray;
    doc.rect(60, rowY, pageWidth, 18).fill(bgColor);

    const scoreColor = sub.score_percentage >= 80 ? colors.success
      : sub.score_percentage >= 60 ? colors.warning : colors.danger;

    const timeStr = sub.time_spent_seconds
      ? `${Math.floor(sub.time_spent_seconds / 60)}m${sub.time_spent_seconds % 60}s`
      : '—';

    const rowData = [
      String(idx + 1),
      `${sub.student?.last_name || ''} ${sub.student?.first_name || ''}`.trim(),
      sub.student?.email || '—',
      `${(sub.score_percentage || 0).toFixed(1)}%`,
      timeStr,
      sub.is_passing === true ? 'REÇU' : sub.is_passing === false ? 'REFUSÉ' : '—',
    ];

    x = 65;
    doc.fillColor(colors.text).font('Helvetica').fontSize(8);

    rowData.forEach((val, i) => {
      const w = Object.values(cols)[i];
      const textColor = i === 3 ? scoreColor
        : (i === 5 && sub.is_passing === true) ? colors.success
        : (i === 5 && sub.is_passing === false) ? colors.danger
        : colors.text;

      doc.fillColor(textColor).font(i === 3 || i === 5 ? 'Helvetica-Bold' : 'Helvetica')
        .text(val, x, rowY + 4, { width: w - 5 });
      x += w;
    });

    doc.y = rowY + 20;
  });
}

function drawFooter(doc, colors) {
  const pageCount = doc.bufferedPageRange().count;
  for (let i = 0; i < pageCount; i++) {
    doc.switchToPage(i);
    doc.fontSize(8).fillColor(colors.gray).font('Helvetica')
      .text(
        `Document généré par EduEval le ${new Date().toLocaleDateString('fr-FR')} • Page ${i + 1}/${pageCount}`,
        60, doc.page.height - 40,
        { width: doc.page.width - 120, align: 'center' }
      );
  }
}

module.exports = { generateResultsPDF };
