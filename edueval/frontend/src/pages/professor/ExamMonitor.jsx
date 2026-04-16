// src/pages/professor/ExamMonitor.jsx
import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { ArrowLeft, Users, CheckCircle, Clock, AlertTriangle, Wifi, WifiOff, XCircle } from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import { connectSocket, watchExam, unwatchExam } from '../../services/socketService';
import api from '../../services/api';

function formatTime(s) {
  const m = Math.floor(s / 60), sec = s % 60;
  return `${m}:${sec.toString().padStart(2, '0')}`;
}

export default function ExamMonitor() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { accessToken } = useAuthStore();
  const [liveData, setLiveData] = useState([]);
  const [wsConnected, setWsConnected] = useState(false);
  const [summary, setSummary] = useState({ total: 0, inProgress: 0, submitted: 0 });

  const { data: exam } = useQuery({
    queryKey: ['exam', id],
    queryFn: () => api.get(`/exams/${id}`).then(r => r.data.exam),
  });

  // Polling du statut live
  const { data: liveStatus } = useQuery({
    queryKey: ['live', id],
    queryFn: () => api.get(`/submissions/exam/${id}/live`).then(r => r.data),
    refetchInterval: 10000,
    onSuccess: (data) => {
      setLiveData(data.liveData || []);
      setSummary(data.summary || {});
    },
  });

  useEffect(() => {
    const socket = connectSocket(accessToken);
    socket.on('connect', () => setWsConnected(true));
    socket.on('disconnect', () => setWsConnected(false));

    watchExam(id, {
      onStudentJoined: (data) => {
        setLiveData(prev => {
          const exists = prev.find(s => s.submissionId === data.submissionId);
          if (exists) return prev;
          return [...prev, { submissionId: data.submissionId, studentId: data.studentId,
            status: 'in_progress', progress: 0, answeredCount: 0 }];
        });
        setSummary(prev => ({ ...prev, total: prev.total + 1, inProgress: prev.inProgress + 1 }));
      },
      onProgress: (data) => {
        setLiveData(prev => prev.map(s =>
          s.submissionId === data.submissionId
            ? { ...s, progress: Math.round((data.progress / data.total) * 100),
                answeredCount: data.progress, remainingSeconds: data.remainingSeconds }
            : s
        ));
      },
      onSubmitted: (data) => {
        setLiveData(prev => prev.map(s =>
          s.submissionId === data.submissionId
            ? { ...s, status: data.autoSubmitted ? 'auto_submitted' : 'submitted', score: data.scorePercentage }
            : s
        ));
        setSummary(prev => ({
          ...prev, inProgress: Math.max(0, prev.inProgress - 1),
          submitted: prev.submitted + 1,
        }));
      },
      onSuspicious: (data) => {
        setLiveData(prev => prev.map(s =>
          s.submissionId === data.submissionId
            ? { ...s, suspicious: true, tabSwitchCount: data.totalTabSwitches }
            : s
        ));
      },
    });

    return () => unwatchExam(id);
  }, [id, accessToken]);

  const statusBg = (status) => {
    if (status === 'in_progress') return 'border-blue-500/30 bg-blue-500/5';
    if (status === 'submitted') return 'border-green-500/30 bg-green-500/5';
    if (status === 'auto_submitted') return 'border-amber-500/30 bg-amber-500/5';
    return 'border-slate-800 bg-slate-900';
  };

  return (
    <div className="min-h-screen bg-slate-950 text-white p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div className="flex items-center gap-4">
          <button onClick={() => navigate('/professor')}
            className="flex items-center gap-2 text-slate-400 hover:text-white transition text-sm">
            <ArrowLeft size={16} /> Retour
          </button>
          <div>
            <h1 className="text-xl font-bold text-white">{exam?.title || 'Surveillance'}</h1>
            <div className="flex items-center gap-2 mt-1">
              {wsConnected
                ? <span className="flex items-center gap-1.5 text-xs text-green-400"><Wifi size={12} /> Temps réel actif</span>
                : <span className="flex items-center gap-1.5 text-xs text-red-400"><WifiOff size={12} /> Déconnecté</span>}
            </div>
          </div>
        </div>
      </div>

      {/* Summary stats */}
      <div className="grid grid-cols-3 gap-4 mb-8">
        {[
          { label: 'Total connectés', value: summary.total || 0, icon: Users, color: 'blue' },
          { label: 'En composition', value: summary.inProgress || 0, icon: Clock, color: 'amber' },
          { label: 'Copies soumises', value: summary.submitted || 0, icon: CheckCircle, color: 'green' },
        ].map(stat => (
          <div key={stat.label} className="bg-slate-900 border border-slate-800 rounded-2xl p-5 flex items-center gap-4">
            <div className={`w-12 h-12 bg-${stat.color}-600/15 rounded-xl flex items-center justify-center`}>
              <stat.icon size={22} className={`text-${stat.color}-400`} />
            </div>
            <div>
              <p className="text-3xl font-bold text-white">{stat.value}</p>
              <p className="text-xs text-slate-500">{stat.label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Live student grid */}
      {liveData.length === 0 ? (
        <div className="text-center py-20 text-slate-500 border border-dashed border-slate-800 rounded-2xl">
          <Users size={48} className="mx-auto mb-3 opacity-30" />
          <p className="text-slate-400 font-medium">En attente des étudiants…</p>
          <p className="text-sm mt-1">Partagez le code <span className="text-blue-400 font-mono">{exam?.access_code}</span> avec vos étudiants</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {liveData.map(student => (
            <motion.div key={student.submissionId}
              layout
              className={`border rounded-2xl p-4 transition ${statusBg(student.status)}`}
            >
              <div className="flex items-center justify-between mb-3">
                <div className="w-9 h-9 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-full flex items-center justify-center text-xs font-bold text-white">
                  {student.student?.first_name?.[0] || '?'}{student.student?.last_name?.[0] || '?'}
                </div>
                <div className="flex items-center gap-2">
                  {student.suspicious && (
                    <span title={`${student.tabSwitchCount} changements d'onglet`}
                      className="flex items-center gap-1 text-xs text-amber-400">
                      <AlertTriangle size={12} /> {student.tabSwitchCount}
                    </span>
                  )}
                  <span className={`w-2 h-2 rounded-full ${
                    student.status === 'in_progress' ? 'bg-blue-400 animate-pulse' :
                    student.status === 'submitted' ? 'bg-green-400' : 'bg-amber-400'
                  }`} />
                </div>
              </div>

              <p className="text-sm font-medium text-white truncate mb-1">
                {student.student ? `${student.student.first_name} ${student.student.last_name}` : 'Étudiant'}
              </p>
              <p className="text-xs text-slate-500 mb-3">
                {student.status === 'in_progress' ? 'En composition'
                  : student.status === 'submitted' ? 'Copie soumise ✓'
                  : 'Soumission auto'}
              </p>

              {student.status === 'in_progress' && (
                <>
                  {/* Barre de progression */}
                  <div className="h-1.5 bg-slate-800 rounded-full mb-2 overflow-hidden">
                    <motion.div
                      animate={{ width: `${student.progress || 0}%` }}
                      className="h-full bg-blue-500 rounded-full"
                      transition={{ duration: 0.5 }}
                    />
                  </div>
                  <div className="flex justify-between text-xs text-slate-500">
                    <span>{student.answeredCount}/{student.totalQuestions || '?'} rép.</span>
                    {student.remainingSeconds !== undefined && (
                      <span className={student.remainingSeconds < 300 ? 'text-red-400 font-medium' : ''}>
                        {formatTime(student.remainingSeconds)}
                      </span>
                    )}
                  </div>
                </>
              )}

              {student.score !== undefined && student.status !== 'in_progress' && (
                <p className={`text-lg font-bold ${
                  student.score >= 80 ? 'text-green-400' :
                  student.score >= 50 ? 'text-amber-400' : 'text-red-400'
                }`}>{student.score?.toFixed(1)}%</p>
              )}
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}
