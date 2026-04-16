// src/pages/student/ExamSession.jsx
import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ChevronLeft, ChevronRight, Send, Clock, AlertTriangle,
  CheckCircle, Circle, Menu, X
} from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import { connectSocket, joinExamSession, leaveExamSession } from '../../services/socketService';
import api from '../../services/api';
import toast from 'react-hot-toast';

function Timer({ seconds, onExpire }) {
  const [remaining, setRemaining] = useState(seconds);

  useEffect(() => {
    if (remaining <= 0) { onExpire(); return; }
    const t = setInterval(() => setRemaining(prev => { if (prev <= 1) { clearInterval(t); onExpire(); return 0; } return prev - 1; }), 1000);
    return () => clearInterval(t);
  }, []);

  const m = Math.floor(remaining / 60);
  const s = remaining % 60;
  const pct = seconds > 0 ? (remaining / seconds) * 100 : 0;
  const urgent = remaining < 300;
  const critical = remaining < 60;

  return (
    <div className={`flex items-center gap-2 px-4 py-2 rounded-xl font-mono font-bold text-sm transition ${
      critical ? 'bg-red-500/20 text-red-400 animate-pulse border border-red-500/30'
      : urgent ? 'bg-amber-500/15 text-amber-400 border border-amber-500/20'
      : 'bg-slate-800 text-slate-300 border border-slate-700'
    }`}>
      <Clock size={15} />
      {m}:{s.toString().padStart(2, '0')}
    </div>
  );
}

export default function ExamSession() {
  const { examId } = useParams();
  const navigate = useNavigate();
  const { accessToken } = useAuthStore();

  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState({});
  const [current, setCurrent] = useState(0);
  const [submissionId, setSubmissionId] = useState(null);
  const [remainingSeconds, setRemainingSeconds] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [showNav, setShowNav] = useState(false);
  const [antiCheat, setAntiCheat] = useState(false);
  const [tabWarnings, setTabWarnings] = useState(0);
  const saveRef = useRef(null);

  // Charger les questions
  useEffect(() => {
    api.get(`/exams/${examId}/questions-for-student`).then(({ data }) => {
      setQuestions(data.questions);
      setAnswers(data.currentAnswers || {});
      setSubmissionId(data.submissionId);
      setRemainingSeconds(data.remainingSeconds);
      setLoading(false);
    }).catch(() => {
      toast.error('Session introuvable');
      navigate('/student');
    });
  }, [examId]);

  // WebSocket
  useEffect(() => {
    if (!submissionId) return;
    const socket = connectSocket(accessToken);
    joinExamSession(examId, submissionId, {
      onTimeWarning: ({ message }) => toast(message, { icon: '⏰' }),
      onForceSubmit: ({ message }) => { toast.error(message); handleSubmit(true); },
    });
    return () => leaveExamSession();
  }, [submissionId]);

  // Anti-triche : détection changement d'onglet
  useEffect(() => {
    if (!antiCheat || !submissionId) return;

    const handleVisibility = () => {
      if (document.hidden) {
        const count = tabWarnings + 1;
        setTabWarnings(count);
        api.post(`/submissions/${submissionId}/log-activity`, {
          type: 'tab_switch', details: { count },
        });
        toast('⚠️ Changement d\'onglet détecté !', { style: { background: '#F59E0B', color: '#000' } });
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);

    // Désactiver copier-coller
    const noop = (e) => e.preventDefault();
    document.addEventListener('copy', noop);
    document.addEventListener('paste', noop);
    document.addEventListener('cut', noop);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      document.removeEventListener('copy', noop);
      document.removeEventListener('paste', noop);
      document.removeEventListener('cut', noop);
    };
  }, [antiCheat, submissionId, tabWarnings]);

  // Auto-save toutes les 15s
  useEffect(() => {
    if (!submissionId) return;
    saveRef.current = setInterval(() => {
      if (Object.keys(answers).length > 0) {
        api.patch(`/submissions/${submissionId}/answers`, { answers, currentQuestion: current })
          .catch(() => {});
      }
    }, 15000);
    return () => clearInterval(saveRef.current);
  }, [submissionId, answers, current]);

  const selectAnswer = (questionId, optionId, isMultiple) => {
    setAnswers(prev => {
      if (isMultiple) {
        const cur = Array.isArray(prev[questionId]) ? prev[questionId] : [];
        const updated = cur.includes(optionId) ? cur.filter(id => id !== optionId) : [...cur, optionId];
        return { ...prev, [questionId]: updated };
      }
      return { ...prev, [questionId]: optionId };
    });
  };

  const handleSubmit = useCallback(async (forced = false) => {
    if (submitting) return;
    if (!forced) {
      const answered = Object.keys(answers).length;
      if (answered < questions.length) {
        const confirm = window.confirm(`Vous avez répondu à ${answered}/${questions.length} questions. Soumettre quand même ?`);
        if (!confirm) return;
      }
    }
    setSubmitting(true);
    try {
      const { data } = await api.post(`/submissions/${submissionId}/submit`, { answers });
      navigate(`/student/exam/${examId}/review`, { state: { result: data } });
    } catch (err) {
      toast.error('Erreur lors de la soumission');
      setSubmitting(false);
    }
  }, [submitting, answers, questions.length, submissionId, examId]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <div className="w-10 h-10 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const q = questions[current];
  const isMultiple = q?.questionType === 'multiple_choice';
  const selectedForCurrent = answers[q?.id];
  const isAnswered = (id) => {
    if (isMultiple) return Array.isArray(selectedForCurrent) && selectedForCurrent.includes(id);
    return selectedForCurrent === id;
  };
  const answeredCount = Object.keys(answers).length;

  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-30 bg-slate-950/95 backdrop-blur border-b border-slate-800 px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button onClick={() => setShowNav(!showNav)}
            className="w-9 h-9 flex items-center justify-center bg-slate-800 rounded-xl hover:bg-slate-700 transition">
            <Menu size={17} />
          </button>
          <span className="text-sm text-slate-400">
            <span className="text-white font-semibold">{current + 1}</span>/{questions.length}
          </span>
        </div>

        <div className="flex items-center gap-3">
          {tabWarnings > 0 && (
            <span className="flex items-center gap-1.5 text-xs text-amber-400">
              <AlertTriangle size={13} /> {tabWarnings} alerte(s)
            </span>
          )}
          {remainingSeconds !== null && (
            <Timer seconds={remainingSeconds} onExpire={() => handleSubmit(true)} />
          )}
          <button onClick={() => handleSubmit(false)} disabled={submitting}
            className="flex items-center gap-2 bg-green-600 hover:bg-green-500 disabled:opacity-50 text-white text-sm font-medium px-4 py-2 rounded-xl transition shadow-lg shadow-green-600/20">
            {submitting ? <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <Send size={14} />}
            Soumettre
          </button>
        </div>
      </header>

      {/* Question navigation sidebar */}
      <AnimatePresence>
        {showNav && (
          <motion.div initial={{ x: '-100%' }} animate={{ x: 0 }} exit={{ x: '-100%' }}
            transition={{ type: 'spring', stiffness: 300, damping: 30 }}
            className="fixed left-0 top-0 h-full w-72 bg-slate-900 border-r border-slate-800 z-40 p-5 overflow-y-auto">
            <div className="flex items-center justify-between mb-5">
              <h2 className="font-semibold text-white">Navigation</h2>
              <button onClick={() => setShowNav(false)}><X size={18} className="text-slate-400 hover:text-white" /></button>
            </div>
            <p className="text-xs text-slate-500 mb-4">{answeredCount}/{questions.length} réponses</p>
            <div className="grid grid-cols-5 gap-2">
              {questions.map((q, i) => {
                const answered = answers[q.id] !== undefined &&
                  (Array.isArray(answers[q.id]) ? answers[q.id].length > 0 : true);
                return (
                  <button key={q.id}
                    onClick={() => { setCurrent(i); setShowNav(false); }}
                    className={`w-full aspect-square rounded-xl text-xs font-bold transition ${
                      i === current ? 'bg-blue-600 text-white'
                      : answered ? 'bg-green-500/20 text-green-400 border border-green-500/30'
                      : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
                    }`}>
                    {i + 1}
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Progress bar */}
      <div className="h-1 bg-slate-900">
        <motion.div animate={{ width: `${((current + 1) / questions.length) * 100}%` }}
          className="h-full bg-blue-600 transition-all" />
      </div>

      {/* Question */}
      <main className="flex-1 flex items-start justify-center p-6">
        <div className="w-full max-w-2xl">
          <AnimatePresence mode="wait">
            <motion.div key={current}
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.2 }}
            >
              {/* Points badge */}
              <div className="flex items-center justify-between mb-5">
                <span className="text-xs font-medium text-slate-500 bg-slate-900 border border-slate-800 px-3 py-1 rounded-full">
                  Question {current + 1} sur {questions.length}
                </span>
                <span className="text-xs font-medium text-blue-400 bg-blue-600/10 border border-blue-600/20 px-3 py-1 rounded-full">
                  {q.points} point{q.points > 1 ? 's' : ''}
                  {isMultiple && ' · Plusieurs réponses'}
                </span>
              </div>

              {/* Question text */}
              <h2 className="text-xl font-semibold text-white mb-8 leading-relaxed">
                {q.questionText}
              </h2>

              {/* Options */}
              <div className="space-y-3">
                {q.options.map((opt, oIdx) => {
                  const selected = isAnswered(opt.id);
                  return (
                    <motion.button key={opt.id}
                      whileTap={{ scale: 0.99 }}
                      onClick={() => selectAnswer(q.id, opt.id, isMultiple)}
                      className={`w-full flex items-center gap-4 p-4 rounded-2xl border text-left transition-all ${
                        selected
                          ? 'bg-blue-600/15 border-blue-500/60 text-white shadow-lg shadow-blue-600/10'
                          : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-600 hover:bg-slate-800'
                      }`}
                    >
                      <div className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 transition ${
                        selected ? 'border-blue-400 bg-blue-500' : 'border-slate-600'
                      }`}>
                        {selected && <CheckCircle size={14} className="text-white" />}
                      </div>
                      <span className={`text-sm font-medium mr-2 shrink-0 ${selected ? 'text-blue-400' : 'text-slate-500'}`}>
                        {String.fromCharCode(65 + oIdx)}.
                      </span>
                      <span className="text-sm leading-relaxed">{opt.text}</span>
                    </motion.button>
                  );
                })}
              </div>
            </motion.div>
          </AnimatePresence>

          {/* Navigation buttons */}
          <div className="flex items-center justify-between mt-8">
            <button onClick={() => setCurrent(p => Math.max(0, p - 1))}
              disabled={current === 0}
              className="flex items-center gap-2 text-sm text-slate-400 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed bg-slate-900 border border-slate-800 hover:border-slate-700 px-4 py-2.5 rounded-xl transition">
              <ChevronLeft size={16} /> Précédent
            </button>

            {current < questions.length - 1 ? (
              <button onClick={() => setCurrent(p => p + 1)}
                className="flex items-center gap-2 text-sm bg-blue-600 hover:bg-blue-500 text-white px-4 py-2.5 rounded-xl transition">
                Suivant <ChevronRight size={16} />
              </button>
            ) : (
              <button onClick={() => handleSubmit(false)} disabled={submitting}
                className="flex items-center gap-2 text-sm bg-green-600 hover:bg-green-500 text-white px-5 py-2.5 rounded-xl transition">
                <Send size={14} /> Terminer et soumettre
              </button>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
