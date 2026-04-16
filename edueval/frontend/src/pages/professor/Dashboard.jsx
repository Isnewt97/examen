// src/pages/professor/Dashboard.jsx
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  Plus, Search, BookOpen, Users, TrendingUp, Clock,
  MoreVertical, Eye, Edit3, BarChart2, Copy, CheckCircle,
  LogOut, Settings, ChevronRight, AlertTriangle, Archive
} from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import api from '../../services/api';
import toast from 'react-hot-toast';
import { formatDistanceToNow } from 'date-fns';
import { fr } from 'date-fns/locale';

const STATUS_CONFIG = {
  draft:     { label: 'Brouillon',  color: 'text-slate-400  bg-slate-400/10  border-slate-400/20' },
  published: { label: 'Publié',     color: 'text-blue-400   bg-blue-400/10   border-blue-400/20' },
  active:    { label: 'En cours',   color: 'text-green-400  bg-green-400/10  border-green-400/20' },
  closed:    { label: 'Fermé',      color: 'text-amber-400  bg-amber-400/10  border-amber-400/20' },
  archived:  { label: 'Archivé',    color: 'text-slate-500  bg-slate-500/10  border-slate-500/20' },
};

export default function ProfessorDashboard() {
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [copiedCode, setCopiedCode] = useState(null);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['exams', search, filterStatus],
    queryFn: () => api.get('/exams', { params: { search, status: filterStatus, limit: 50 } }).then(r => r.data),
  });

  const exams = data?.exams || [];

  const stats = {
    total: exams.length,
    active: exams.filter(e => e.status === 'active').length,
    published: exams.filter(e => e.status === 'published').length,
    totalStudents: exams.reduce((s, e) => s + (e.submissionsCount || 0), 0),
  };

  const copyCode = (code) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    toast.success('Code copié !');
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      {/* ── Sidebar ─────────────────────────────────────────── */}
      <aside className="fixed left-0 top-0 h-full w-64 bg-slate-900 border-r border-slate-800 flex flex-col z-20">
        <div className="p-5 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-blue-600 rounded-xl flex items-center justify-center">
              <BookOpen size={18} />
            </div>
            <span className="font-bold text-lg tracking-tight">EduEval</span>
          </div>
        </div>

        <nav className="flex-1 p-4 space-y-1">
          {[
            { icon: BarChart2, label: 'Tableau de bord', active: true },
            { icon: BookOpen, label: 'Mes évaluations', path: '/professor' },
          ].map(item => (
            <button key={item.label}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                item.active
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              <item.icon size={17} />
              {item.label}
            </button>
          ))}
        </nav>

        <div className="p-4 border-t border-slate-800 space-y-1">
          <div className="flex items-center gap-3 px-3 py-2 mb-2">
            <div className="w-8 h-8 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-full flex items-center justify-center text-xs font-bold">
              {user?.firstName?.[0]}{user?.lastName?.[0]}
            </div>
            <div className="overflow-hidden">
              <p className="text-sm font-medium text-white truncate">{user?.firstName} {user?.lastName}</p>
              <p className="text-xs text-slate-500 truncate">{user?.email}</p>
            </div>
          </div>
          <button onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3 py-2 text-sm text-slate-400 hover:text-red-400 hover:bg-red-400/10 rounded-xl transition">
            <LogOut size={16} /> Déconnexion
          </button>
        </div>
      </aside>

      {/* ── Main ────────────────────────────────────────────── */}
      <main className="ml-64 p-8">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-2xl font-bold text-white">Tableau de bord</h1>
            <p className="text-slate-400 text-sm mt-1">Bonjour, {user?.firstName} 👋</p>
          </div>
          <Link to="/professor/exam/new"
            className="flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white font-medium px-4 py-2.5 rounded-xl transition shadow-lg shadow-blue-600/30 text-sm">
            <Plus size={16} /> Nouvelle évaluation
          </Link>
        </div>

        {/* Stats cards */}
        <div className="grid grid-cols-4 gap-4 mb-8">
          {[
            { label: 'Total évaluations', value: stats.total, icon: BookOpen, color: 'blue' },
            { label: 'En cours', value: stats.active, icon: Clock, color: 'green' },
            { label: 'Publiées', value: stats.published, icon: CheckCircle, color: 'indigo' },
            { label: 'Participants totaux', value: stats.totalStudents, icon: Users, color: 'amber' },
          ].map((stat, i) => (
            <motion.div key={stat.label}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.08 }}
              className="bg-slate-900 border border-slate-800 rounded-2xl p-5"
            >
              <div className={`w-10 h-10 rounded-xl bg-${stat.color}-600/15 flex items-center justify-center mb-3`}>
                <stat.icon size={20} className={`text-${stat.color}-400`} />
              </div>
              <p className="text-2xl font-bold text-white">{stat.value}</p>
              <p className="text-xs text-slate-500 mt-1">{stat.label}</p>
            </motion.div>
          ))}
        </div>

        {/* Filters */}
        <div className="flex items-center gap-3 mb-5">
          <div className="relative flex-1 max-w-xs">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
            <input value={search} onChange={e => setSearch(e.target.value)}
              placeholder="Rechercher une évaluation..."
              className="w-full bg-slate-900 border border-slate-800 text-white placeholder-slate-500 rounded-xl pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:border-blue-500 transition"
            />
          </div>
          <div className="flex gap-1">
            {['', 'draft', 'published', 'active', 'closed'].map(s => (
              <button key={s}
                onClick={() => setFilterStatus(s)}
                className={`px-3 py-2 text-xs font-medium rounded-lg transition ${
                  filterStatus === s
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 bg-slate-900 border border-slate-800 hover:border-slate-700'
                }`}
              >
                {s === '' ? 'Tous' : STATUS_CONFIG[s]?.label}
              </button>
            ))}
          </div>
        </div>

        {/* Exams list */}
        {isLoading ? (
          <div className="space-y-3">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="h-20 bg-slate-900 border border-slate-800 rounded-2xl animate-pulse" />
            ))}
          </div>
        ) : exams.length === 0 ? (
          <div className="text-center py-20 text-slate-500">
            <BookOpen size={48} className="mx-auto mb-4 opacity-30" />
            <p className="text-lg font-medium text-slate-400">Aucune évaluation</p>
            <p className="text-sm mt-1">Créez votre première évaluation pour commencer</p>
            <Link to="/professor/exam/new"
              className="inline-flex items-center gap-2 mt-6 bg-blue-600 text-white px-5 py-2.5 rounded-xl text-sm font-medium hover:bg-blue-500 transition">
              <Plus size={16} /> Créer une évaluation
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {exams.map((exam, i) => (
              <motion.div key={exam.id}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.04 }}
                className="bg-slate-900 border border-slate-800 hover:border-slate-700 rounded-2xl p-5 flex items-center gap-5 group transition"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-3 mb-1">
                    <h3 className="font-semibold text-white truncate">{exam.title}</h3>
                    <span className={`text-xs font-medium px-2.5 py-0.5 rounded-full border ${STATUS_CONFIG[exam.status]?.color}`}>
                      {STATUS_CONFIG[exam.status]?.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-4 text-xs text-slate-500">
                    {exam.subject && <span className="text-slate-400">{exam.subject}</span>}
                    <span className="flex items-center gap-1"><BookOpen size={11} /> {exam.questionsCount} questions</span>
                    <span className="flex items-center gap-1"><Users size={11} /> {exam.submissionsCount} participants</span>
                    <span className="flex items-center gap-1"><Clock size={11} /> {exam.duration_minutes} min</span>
                    <span>{formatDistanceToNow(new Date(exam.created_at), { addSuffix: true, locale: fr })}</span>
                  </div>
                </div>

                {/* Code d'accès */}
                {exam.access_code && (
                  <button onClick={() => copyCode(exam.access_code)}
                    className="flex items-center gap-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl px-3 py-2 text-xs font-mono font-medium text-slate-300 transition group/code">
                    {copiedCode === exam.access_code
                      ? <CheckCircle size={13} className="text-green-400" />
                      : <Copy size={13} className="text-slate-500 group-hover/code:text-slate-300" />}
                    {exam.access_code}
                  </button>
                )}

                {/* Actions */}
                <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition">
                  {exam.status === 'active' && (
                    <Link to={`/professor/exam/${exam.id}/monitor`}
                      className="flex items-center gap-1.5 text-xs bg-green-600/15 text-green-400 hover:bg-green-600/25 border border-green-600/25 px-3 py-1.5 rounded-lg transition">
                      <Eye size={13} /> Suivi live
                    </Link>
                  )}
                  {['submitted', 'closed'].includes(exam.status) || exam.submittedCount > 0 ? (
                    <Link to={`/professor/exam/${exam.id}/results`}
                      className="flex items-center gap-1.5 text-xs bg-blue-600/15 text-blue-400 hover:bg-blue-600/25 border border-blue-600/25 px-3 py-1.5 rounded-lg transition">
                      <BarChart2 size={13} /> Résultats
                    </Link>
                  ) : null}
                  {exam.status === 'draft' && (
                    <Link to={`/professor/exam/${exam.id}/edit`}
                      className="flex items-center gap-1.5 text-xs bg-slate-800 text-slate-400 hover:text-white hover:bg-slate-700 border border-slate-700 px-3 py-1.5 rounded-lg transition">
                      <Edit3 size={13} /> Modifier
                    </Link>
                  )}
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
