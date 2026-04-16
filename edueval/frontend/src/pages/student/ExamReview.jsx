// src/pages/student/ExamReview.jsx
import { useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { CheckCircle, XCircle, Home, TrendingUp, Clock } from 'lucide-react';

export default function ExamReview() {
  const { state } = useLocation();
  const navigate = useNavigate();
  const result = state?.result;

  if (!result) {
    navigate('/student');
    return null;
  }

  const { scorePercentage, score, totalPoints, isPassing, timeSpent, detailedResults, message } = result;

  const grade = scorePercentage >= 80 ? { label: 'Excellent', color: 'text-green-400', bg: 'bg-green-400/10 border-green-400/20' }
    : scorePercentage >= 60 ? { label: 'Bien', color: 'text-blue-400', bg: 'bg-blue-400/10 border-blue-400/20' }
    : scorePercentage >= 40 ? { label: 'Passable', color: 'text-amber-400', bg: 'bg-amber-400/10 border-amber-400/20' }
    : { label: 'Insuffisant', color: 'text-red-400', bg: 'bg-red-400/10 border-red-400/20' };

  const formatTime = (s) => s ? `${Math.floor(s / 60)}m ${s % 60}s` : '—';

  return (
    <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6">
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-lg">

        {/* Score principal */}
        <div className="text-center mb-8">
          <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.2, type: 'spring' }}
            className={`inline-flex items-center justify-center w-32 h-32 rounded-full border-4 ${
              isPassing === true ? 'border-green-500 bg-green-500/10'
              : isPassing === false ? 'border-red-500 bg-red-500/10'
              : 'border-blue-500 bg-blue-500/10'
            } mb-5`}>
            <div className="text-center">
              <p className={`text-4xl font-bold ${
                isPassing === true ? 'text-green-400' : isPassing === false ? 'text-red-400' : 'text-blue-400'
              }`}>{scorePercentage?.toFixed(1) ?? '—'}%</p>
            </div>
          </motion.div>

          <h1 className="text-2xl font-bold text-white mb-2">
            {isPassing === true ? '🎉 Félicitations !' : isPassing === false ? 'Épreuve terminée' : 'Copie soumise'}
          </h1>

          <div className="flex items-center justify-center gap-4 text-sm text-slate-400">
            {score !== undefined && totalPoints && (
              <span>{score} / {totalPoints} pts</span>
            )}
            {timeSpent && (
              <span className="flex items-center gap-1"><Clock size={13} /> {formatTime(timeSpent)}</span>
            )}
          </div>
        </div>

        {/* Badge mention */}
        <div className={`inline-flex items-center gap-2 px-4 py-2 rounded-full border text-sm font-medium ${grade.bg} ${grade.color} mb-6 mx-auto block w-fit`}>
          <TrendingUp size={15} /> {grade.label}
          {isPassing !== null && (
            isPassing ? <CheckCircle size={15} /> : <XCircle size={15} />
          )}
        </div>

        {/* Détail questions */}
        {detailedResults && detailedResults.length > 0 && (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 mb-6">
            <h2 className="font-semibold text-white mb-4 text-sm">Détail des réponses</h2>
            <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
              {detailedResults.map((r, i) => (
                <div key={r.questionId}
                  className={`flex items-start gap-3 p-3 rounded-xl border text-sm ${
                    r.isCorrect ? 'bg-green-500/5 border-green-500/20' : 'bg-red-500/5 border-red-500/20'
                  }`}>
                  <div className={`shrink-0 mt-0.5 ${r.isCorrect ? 'text-green-400' : 'text-red-400'}`}>
                    {r.isCorrect ? <CheckCircle size={16} /> : <XCircle size={16} />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-slate-300 text-xs leading-relaxed truncate">{r.questionText}</p>
                    {!r.isCorrect && r.explanation && (
                      <p className="text-slate-500 text-xs mt-1 italic">{r.explanation}</p>
                    )}
                  </div>
                  <span className={`text-xs font-bold shrink-0 ${r.isCorrect ? 'text-green-400' : 'text-red-400'}`}>
                    {r.isCorrect ? `+${r.points}` : '0'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {!detailedResults && (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 mb-6 text-center text-slate-500 text-sm">
            Le professeur a choisi de ne pas afficher le détail des résultats.
          </div>
        )}

        <button onClick={() => navigate('/student')}
          className="w-full flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-500 text-white font-medium py-3.5 rounded-xl transition">
          <Home size={17} /> Retour à l'accueil
        </button>
      </motion.div>
    </div>
  );
}
