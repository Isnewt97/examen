// src/pages/student/Dashboard.jsx
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { BookOpen, ArrowRight, LogOut, Hash, Clock, CheckCircle, User } from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import api from '../../services/api';
import toast from 'react-hot-toast';

export default function StudentDashboard() {
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [examPreview, setExamPreview] = useState(null);

  const handleLogout = async () => { await logout(); navigate('/login'); };

  const lookupCode = async (e) => {
    e.preventDefault();
    if (!code.trim()) return;
    setLoading(true);
    setExamPreview(null);
    try {
      const { data } = await api.get(`/exams/code/${code.trim().toUpperCase()}`);
      setExamPreview(data.exam);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Code invalide ou épreuve non disponible');
    } finally { setLoading(false); }
  };

  const startExam = async () => {
    if (!examPreview) return;
    setLoading(true);
    try {
      await api.post('/submissions/start', { examId: examPreview.id });
      navigate(`/student/exam/${examPreview.id}/session`);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Impossible de démarrer l\'épreuve');
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col">
      {/* Top nav */}
      <header className="border-b border-slate-800 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 bg-blue-600 rounded-xl flex items-center justify-center">
            <BookOpen size={18} />
          </div>
          <span className="font-bold text-lg">EduEval</span>
        </div>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 text-sm text-slate-400">
            <div className="w-7 h-7 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-full flex items-center justify-center text-xs font-bold text-white">
              {user?.firstName?.[0]}{user?.lastName?.[0]}
            </div>
            {user?.firstName} {user?.lastName}
          </div>
          <button onClick={handleLogout}
            className="flex items-center gap-1.5 text-xs text-slate-500 hover:text-red-400 transition">
            <LogOut size={14} /> Déconnexion
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-md">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="text-center mb-10">
            <h1 className="text-3xl font-bold text-white mb-2">
              Bonjour, {user?.firstName} 👋
            </h1>
            <p className="text-slate-400">Entrez le code de votre épreuve pour commencer</p>
          </motion.div>

          {/* Code input */}
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
            <form onSubmit={lookupCode} className="flex gap-2 mb-6">
              <div className="relative flex-1">
                <Hash size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500" />
                <input
                  value={code}
                  onChange={e => setCode(e.target.value.toUpperCase())}
                  placeholder="Ex: MATH-2024-XK7P"
                  className="w-full bg-slate-900 border border-slate-700 text-white placeholder-slate-500 rounded-xl pl-10 pr-4 py-3.5 font-mono text-sm focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition uppercase tracking-widest"
                />
              </div>
              <button type="submit" disabled={loading || !code.trim()}
                className="bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white px-5 rounded-xl transition font-medium">
                {loading
                  ? <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin block" />
                  : <ArrowRight size={18} />}
              </button>
            </form>

            {/* Exam preview card */}
            {examPreview && (
              <motion.div
                initial={{ opacity: 0, scale: 0.97 }}
                animate={{ opacity: 1, scale: 1 }}
                className="bg-slate-900 border border-blue-500/30 rounded-2xl p-6 mb-4"
              >
                <div className="flex items-start gap-4 mb-5">
                  <div className="w-12 h-12 bg-blue-600/20 rounded-xl flex items-center justify-center shrink-0">
                    <BookOpen size={22} className="text-blue-400" />
                  </div>
                  <div>
                    <h2 className="font-bold text-white text-lg">{examPreview.title}</h2>
                    {examPreview.subject && (
                      <span className="text-xs text-blue-400 bg-blue-600/10 px-2 py-0.5 rounded-full">{examPreview.subject}</span>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3 mb-5">
                  {[
                    { icon: Clock, label: 'Durée', value: `${examPreview.durationMinutes} min` },
                    { icon: CheckCircle, label: 'Questions', value: examPreview.questionsCount },
                    { icon: User, label: 'Professeur', value: examPreview.professor?.last_name || '—' },
                  ].map(item => (
                    <div key={item.label} className="bg-slate-800 rounded-xl p-3 text-center">
                      <item.icon size={16} className="text-slate-400 mx-auto mb-1" />
                      <p className="text-white font-semibold text-sm">{item.value}</p>
                      <p className="text-slate-500 text-xs">{item.label}</p>
                    </div>
                  ))}
                </div>

                {examPreview.description && (
                  <p className="text-sm text-slate-400 mb-5 bg-slate-800 rounded-xl p-3">{examPreview.description}</p>
                )}

                {examPreview.antiCheatEnabled && (
                  <div className="flex items-center gap-2 text-xs text-amber-400 bg-amber-400/10 border border-amber-400/20 rounded-xl p-3 mb-4">
                    ⚠️ Mode examen sécurisé activé — les changements d'onglet seront enregistrés
                  </div>
                )}

                <button onClick={startExam} disabled={loading}
                  className="w-full bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-semibold py-3.5 rounded-xl flex items-center justify-center gap-2 transition shadow-lg shadow-blue-600/30">
                  {loading
                    ? <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    : <><ArrowRight size={18} /> Démarrer l'épreuve</>}
                </button>
              </motion.div>
            )}
          </motion.div>

          {/* Help */}
          <p className="text-center text-xs text-slate-600 mt-6">
            Le code vous a été communiqué par votre enseignant
          </p>
        </div>
      </main>
    </div>
  );
}
