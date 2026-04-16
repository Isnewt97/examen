// src/pages/professor/ExamResults.jsx
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { ArrowLeft, Download, Users, TrendingUp, Award, BarChart2, AlertTriangle } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import api from '../../services/api';
import toast from 'react-hot-toast';

export default function ExamResults() {
  const { id } = useParams();
  const navigate = useNavigate();

  const { data, isLoading } = useQuery({
    queryKey: ['results', id],
    queryFn: () => api.get(`/exams/${id}/results`).then(r => r.data),
  });

  const exportPDF = async () => {
    try {
      const res = await api.get(`/exams/${id}/export-pdf`, { responseType: 'blob' });
      const url = URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const a = document.createElement('a');
      a.href = url; a.download = `resultats_${id}.pdf`; a.click();
      URL.revokeObjectURL(url);
    } catch { toast.error('Erreur export PDF'); }
  };

  if (isLoading) return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center">
      <span className="w-10 h-10 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
    </div>
  );

  const { stats, submissions, questionStats, exam } = data || {};
  const distData = stats ? Object.entries(stats.distribution).map(([range, count]) => ({ range, count })) : [];
  const COLORS = ['#EF4444', '#F97316', '#F59E0B', '#3B82F6', '#10B981'];

  return (
    <div className="min-h-screen bg-slate-950 text-white p-6">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-4">
            <button onClick={() => navigate('/professor')}
              className="flex items-center gap-2 text-slate-400 hover:text-white transition text-sm">
              <ArrowLeft size={16} /> Retour
            </button>
            <div>
              <h1 className="text-xl font-bold text-white">{exam?.title}</h1>
              <p className="text-xs text-slate-500">{stats?.count || 0} copie(s) soumise(s)</p>
            </div>
          </div>
          <button onClick={exportPDF}
            className="flex items-center gap-2 text-sm bg-blue-600 hover:bg-blue-500 text-white px-4 py-2.5 rounded-xl transition">
            <Download size={15} /> Exporter PDF
          </button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-4 gap-4 mb-8">
          {[
            { label: 'Moyenne', value: `${stats?.average?.toFixed(1) || 0}%`, icon: TrendingUp, color: 'blue' },
            { label: 'Meilleur score', value: `${stats?.highest?.toFixed(1) || 0}%`, icon: Award, color: 'green' },
            { label: 'Copies', value: stats?.count || 0, icon: Users, color: 'indigo' },
            { label: 'Taux réussite', value: stats?.passingRate != null ? `${stats.passingRate.toFixed(0)}%` : '—', icon: BarChart2, color: 'amber' },
          ].map((s, i) => (
            <motion.div key={s.label} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.07 }}
              className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
              <div className={`w-10 h-10 bg-${s.color}-600/15 rounded-xl flex items-center justify-center mb-3`}>
                <s.icon size={19} className={`text-${s.color}-400`} />
              </div>
              <p className="text-2xl font-bold text-white">{s.value}</p>
              <p className="text-xs text-slate-500 mt-1">{s.label}</p>
            </motion.div>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-6 mb-8">
          {/* Distribution chart */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
            <h2 className="font-semibold text-white mb-4 text-sm">Distribution des scores</h2>
            <ResponsiveContainer width="100%" height={180}>
              <BarChart data={distData} barSize={32}>
                <XAxis dataKey="range" tick={{ fill: '#64748B', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#64748B', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ background: '#1E293B', border: '1px solid #334155', borderRadius: 8, color: '#F8FAFC' }} />
                <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                  {distData.map((_, i) => <Cell key={i} fill={COLORS[i]} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Questions difficiles */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
            <h2 className="font-semibold text-white mb-4 text-sm">Questions les plus ratées</h2>
            <div className="space-y-2 max-h-44 overflow-y-auto">
              {(questionStats || []).sort((a, b) => a.correctRate - b.correctRate).slice(0, 5).map(q => (
                <div key={q.questionId} className="flex items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <p className="text-xs text-slate-400 truncate">{q.questionText}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="w-20 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                      <div className="h-full bg-red-500 rounded-full" style={{ width: `${100 - q.correctRate}%` }} />
                    </div>
                    <span className={`text-xs font-medium w-10 text-right ${q.correctRate < 50 ? 'text-red-400' : 'text-amber-400'}`}>
                      {q.correctRate.toFixed(0)}%
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Classement */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
            <h2 className="font-semibold text-white text-sm">Classement des étudiants</h2>
            <span className="text-xs text-slate-500">{submissions?.length || 0} résultats</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="text-left text-xs text-slate-500 border-b border-slate-800">
                  {['#', 'Étudiant', 'Email', 'Score', 'Temps', 'Statut', 'Onglets'].map(h => (
                    <th key={h} className="px-4 py-3 font-medium">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(submissions || []).map((sub, i) => (
                  <tr key={sub.student?.id || i}
                    className="border-b border-slate-800/50 hover:bg-slate-800/40 transition text-sm">
                    <td className="px-4 py-3 text-slate-500 font-mono">{sub.rank}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-full flex items-center justify-center text-xs font-bold shrink-0">
                          {sub.student?.first_name?.[0]}{sub.student?.last_name?.[0]}
                        </div>
                        <span className="text-white font-medium">{sub.student?.last_name} {sub.student?.first_name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-500 text-xs">{sub.student?.email}</td>
                    <td className="px-4 py-3">
                      <span className={`font-bold ${
                        sub.scorePercentage >= 80 ? 'text-green-400' :
                        sub.scorePercentage >= 60 ? 'text-amber-400' : 'text-red-400'
                      }`}>{sub.scorePercentage?.toFixed(1)}%</span>
                    </td>
                    <td className="px-4 py-3 text-slate-400 text-xs">
                      {sub.timeSpent ? `${Math.floor(sub.timeSpent / 60)}m${sub.timeSpent % 60}s` : '—'}
                    </td>
                    <td className="px-4 py-3">
                      {sub.isPassing === true
                        ? <span className="text-xs text-green-400 bg-green-400/10 border border-green-400/20 px-2 py-0.5 rounded-full">Reçu</span>
                        : sub.isPassing === false
                        ? <span className="text-xs text-red-400 bg-red-400/10 border border-red-400/20 px-2 py-0.5 rounded-full">Refusé</span>
                        : <span className="text-xs text-slate-500">—</span>}
                    </td>
                    <td className="px-4 py-3">
                      {sub.tabSwitchCount > 0 && (
                        <span className="flex items-center gap-1 text-xs text-amber-400">
                          <AlertTriangle size={12} /> {sub.tabSwitchCount}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
