// src/pages/professor/ExamEditor.jsx
import { useState, useCallback } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft, Upload, Sparkles, Plus, Trash2, Save,
  Check, ChevronDown, ChevronUp, GripVertical, AlertCircle,
  FileText, Loader, Send, Settings, Eye
} from 'lucide-react';
import api from '../../services/api';
import toast from 'react-hot-toast';

export default function ExamEditor() {
  const { id } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const isNew = !id;

  const [tab, setTab] = useState('info'); // 'info' | 'questions' | 'settings'
  const [examData, setExamData] = useState({
    title: '', description: '', subject: '',
    durationMinutes: 60, passingScore: 50,
    showScoreToStudent: true, randomizeQuestions: false,
    antiCheatEnabled: false, maxTabSwitches: 3,
  });
  const [questions, setQuestions] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [examId, setExamId] = useState(id || null);
  const [aiOptions, setAiOptions] = useState({ numQuestions: 10, difficulty: 'medium' });
  const [showAiOptions, setShowAiOptions] = useState(false);

  // Charger l'examen existant
  useQuery({
    queryKey: ['exam', id],
    queryFn: () => api.get(`/exams/${id}`).then(r => r.data.exam),
    enabled: !!id,
    onSuccess: (exam) => {
      setExamData({
        title: exam.title, description: exam.description || '',
        subject: exam.subject || '', durationMinutes: exam.duration_minutes,
        passingScore: exam.passing_score || 50,
        showScoreToStudent: exam.show_score_to_student,
        randomizeQuestions: exam.randomize_questions,
        antiCheatEnabled: exam.anti_cheat_enabled,
        maxTabSwitches: exam.max_tab_switches,
      });
      setQuestions((exam.questions || []).map(q => ({
        id: q.id, questionText: q.question_text, questionType: q.question_type,
        options: q.options, points: q.points, explanation: q.explanation || '',
      })));
    },
  });

  // Sauvegarde de l'examen
  const saveExam = async () => {
    if (!examData.title.trim()) return toast.error('Le titre est requis');
    setSaving(true);
    try {
      if (examId) {
        await api.put(`/exams/${examId}`, examData);
        toast.success('Modifications sauvegardées');
      } else {
        const { data } = await api.post('/exams', examData);
        setExamId(data.exam.id);
        navigate(`/professor/exam/${data.exam.id}/edit`, { replace: true });
        toast.success('Évaluation créée !');
      }
      qc.invalidateQueries(['exams']);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Erreur de sauvegarde');
    } finally {
      setSaving(false);
    }
  };

  // Import PDF + IA
  const handlePDFImport = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!examId) {
      toast.error('Sauvegardez d\'abord l\'évaluation avant d\'importer un PDF');
      return;
    }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('pdf', file);
      fd.append('numQuestions', aiOptions.numQuestions);
      fd.append('difficulty', aiOptions.difficulty);
      const { data } = await api.post(`/exams/${examId}/import-pdf`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setQuestions(data.questions.map(q => ({
        id: q.id, questionText: q.question_text, questionType: q.question_type,
        options: q.options, points: q.points, explanation: q.explanation || '',
        isNew: false,
      })));
      toast.success(`🎉 ${data.questions.length} questions générées par l'IA !`);
      setTab('questions');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Erreur lors de l\'import PDF');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  // Ajouter une question vide
  const addQuestion = () => {
    setQuestions(prev => [...prev, {
      _tempId: Date.now(), questionText: '', questionType: 'single_choice',
      options: [
        { id: `o1_${Date.now()}`, text: '', is_correct: true },
        { id: `o2_${Date.now()}`, text: '', is_correct: false },
        { id: `o3_${Date.now()}`, text: '', is_correct: false },
        { id: `o4_${Date.now()}`, text: '', is_correct: false },
      ],
      points: 1, explanation: '', isNew: true,
    }]);
  };

  const updateQuestion = (idx, updates) => {
    setQuestions(prev => prev.map((q, i) => i === idx ? { ...q, ...updates } : q));
  };

  const updateOption = (qIdx, oIdx, field, value) => {
    setQuestions(prev => prev.map((q, i) => {
      if (i !== qIdx) return q;
      const opts = q.options.map((o, j) => {
        if (j !== oIdx) return o;
        return { ...o, [field]: value };
      });
      // Single choice: une seule bonne réponse
      if (field === 'is_correct' && value && q.questionType === 'single_choice') {
        return { ...q, options: opts.map((o, j) => ({ ...o, is_correct: j === oIdx })) };
      }
      return { ...q, options: opts };
    }));
  };

  const deleteQuestion = (idx) => {
    setQuestions(prev => prev.filter((_, i) => i !== idx));
  };

  // Publier l'examen
  const publish = async () => {
    if (questions.length === 0) return toast.error('Ajoutez au moins une question');
    try {
      await saveExam();
      const { data } = await api.post(`/exams/${examId}/publish`);
      toast.success(`✅ Évaluation publiée ! Code: ${data.accessCode}`, { duration: 6000 });
      navigate('/professor');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Erreur de publication');
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      {/* Top bar */}
      <div className="sticky top-0 z-20 bg-slate-950/95 backdrop-blur border-b border-slate-800 px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <button onClick={() => navigate('/professor')}
            className="flex items-center gap-2 text-slate-400 hover:text-white transition text-sm">
            <ArrowLeft size={16} /> Retour
          </button>
          <div className="w-px h-4 bg-slate-800" />
          <h1 className="font-semibold text-white text-sm">{examData.title || 'Nouvelle évaluation'}</h1>
        </div>

        <div className="flex items-center gap-2">
          <button onClick={saveExam} disabled={saving}
            className="flex items-center gap-2 text-sm bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white px-4 py-2 rounded-xl transition disabled:opacity-50">
            {saving ? <Loader size={14} className="animate-spin" /> : <Save size={14} />}
            Sauvegarder
          </button>
          {examId && questions.length > 0 && (
            <button onClick={publish}
              className="flex items-center gap-2 text-sm bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded-xl transition shadow-lg shadow-blue-600/30">
              <Send size={14} /> Publier l'évaluation
            </button>
          )}
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-6 py-8">
        {/* Tabs */}
        <div className="flex gap-1 bg-slate-900 rounded-xl p-1 mb-8 w-fit">
          {[
            { key: 'info', label: 'Informations' },
            { key: 'questions', label: `Questions (${questions.length})` },
            { key: 'settings', label: 'Paramètres' },
          ].map(t => (
            <button key={t.key} onClick={() => setTab(t.key)}
              className={`px-4 py-2 text-sm font-medium rounded-lg transition ${
                tab === t.key ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
              }`}>
              {t.label}
            </button>
          ))}
        </div>

        {/* ── Tab: Informations ── */}
        {tab === 'info' && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-5">
            <div className="grid grid-cols-2 gap-5">
              <div className="col-span-2">
                <label className="block text-xs font-medium text-slate-400 uppercase tracking-wider mb-2">Titre de l'évaluation *</label>
                <input value={examData.title}
                  onChange={e => setExamData({ ...examData, title: e.target.value })}
                  placeholder="Ex: Mathématiques - Algèbre Linéaire"
                  className="w-full bg-slate-900 border border-slate-800 text-white placeholder-slate-500 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-blue-500 transition"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-400 uppercase tracking-wider mb-2">Matière</label>
                <input value={examData.subject}
                  onChange={e => setExamData({ ...examData, subject: e.target.value })}
                  placeholder="Ex: Mathématiques"
                  className="w-full bg-slate-900 border border-slate-800 text-white placeholder-slate-500 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-blue-500 transition"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-400 uppercase tracking-wider mb-2">Durée (minutes) *</label>
                <input type="number" min={1} max={480} value={examData.durationMinutes}
                  onChange={e => setExamData({ ...examData, durationMinutes: parseInt(e.target.value) || 60 })}
                  className="w-full bg-slate-900 border border-slate-800 text-white rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-blue-500 transition"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-slate-400 uppercase tracking-wider mb-2">Description (optionnel)</label>
                <textarea value={examData.description} rows={3}
                  onChange={e => setExamData({ ...examData, description: e.target.value })}
                  placeholder="Instructions pour les étudiants..."
                  className="w-full bg-slate-900 border border-slate-800 text-white placeholder-slate-500 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-blue-500 transition resize-none"
                />
              </div>
            </div>

            {/* PDF Import */}
            <div className="mt-6 border border-dashed border-slate-700 rounded-2xl p-6 bg-slate-900/50">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 bg-purple-600/15 rounded-xl flex items-center justify-center shrink-0">
                  <Sparkles size={22} className="text-purple-400" />
                </div>
                <div className="flex-1">
                  <h3 className="font-semibold text-white mb-1">Importer un PDF et générer les QCM avec l'IA</h3>
                  <p className="text-sm text-slate-500 mb-4">
                    Uploadez votre cours ou sujet d'examen — l'IA génère automatiquement les questions et réponses.
                    {!examId && <span className="text-amber-400"> Sauvegardez d'abord l'évaluation.</span>}
                  </p>

                  <div className="flex items-center gap-3">
                    <button onClick={() => setShowAiOptions(!showAiOptions)}
                      className="flex items-center gap-2 text-xs text-slate-400 hover:text-white bg-slate-800 border border-slate-700 px-3 py-2 rounded-lg transition">
                      <Settings size={13} /> Options IA
                      {showAiOptions ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                    </button>

                    <label className={`flex items-center gap-2 text-sm font-medium px-4 py-2.5 rounded-xl cursor-pointer transition ${
                      examId && !uploading
                        ? 'bg-purple-600 hover:bg-purple-500 text-white shadow-lg shadow-purple-600/30'
                        : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                    }`}>
                      {uploading
                        ? <><Loader size={15} className="animate-spin" /> Génération en cours…</>
                        : <><Upload size={15} /> Importer un PDF</>}
                      <input type="file" accept=".pdf" className="hidden"
                        onChange={handlePDFImport} disabled={!examId || uploading} />
                    </label>
                  </div>

                  <AnimatePresence>
                    {showAiOptions && (
                      <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }} className="mt-4 grid grid-cols-2 gap-3">
                        <div>
                          <label className="text-xs text-slate-400 mb-1 block">Nombre de questions</label>
                          <input type="number" min={3} max={50} value={aiOptions.numQuestions}
                            onChange={e => setAiOptions({ ...aiOptions, numQuestions: parseInt(e.target.value) })}
                            className="w-full bg-slate-800 border border-slate-700 text-white rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-purple-500 transition"
                          />
                        </div>
                        <div>
                          <label className="text-xs text-slate-400 mb-1 block">Difficulté</label>
                          <select value={aiOptions.difficulty}
                            onChange={e => setAiOptions({ ...aiOptions, difficulty: e.target.value })}
                            className="w-full bg-slate-800 border border-slate-700 text-white rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-purple-500 transition">
                            <option value="easy">Facile</option>
                            <option value="medium">Moyen</option>
                            <option value="hard">Difficile</option>
                          </select>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {/* ── Tab: Questions ── */}
        {tab === 'questions' && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-sm text-slate-400">{questions.length} question(s)</p>
              <button onClick={addQuestion}
                className="flex items-center gap-2 text-sm bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded-xl transition">
                <Plus size={15} /> Ajouter une question
              </button>
            </div>

            {questions.length === 0 ? (
              <div className="text-center py-16 text-slate-500 border border-dashed border-slate-800 rounded-2xl">
                <FileText size={40} className="mx-auto mb-3 opacity-30" />
                <p className="text-slate-400 font-medium">Aucune question</p>
                <p className="text-sm mt-1">Importez un PDF ou ajoutez des questions manuellement</p>
              </div>
            ) : (
              questions.map((q, qIdx) => (
                <motion.div key={q.id || q._tempId}
                  initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                  className="bg-slate-900 border border-slate-800 rounded-2xl p-5"
                >
                  <div className="flex items-start gap-4">
                    <span className="w-7 h-7 bg-blue-600/20 text-blue-400 text-xs font-bold rounded-lg flex items-center justify-center shrink-0 mt-0.5">
                      {qIdx + 1}
                    </span>
                    <div className="flex-1 space-y-3">
                      <textarea value={q.questionText} rows={2}
                        onChange={e => updateQuestion(qIdx, { questionText: e.target.value })}
                        placeholder="Saisir la question..."
                        className="w-full bg-slate-800 border border-slate-700 text-white placeholder-slate-500 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-blue-500 transition resize-none"
                      />

                      <div className="space-y-2">
                        {q.options.map((opt, oIdx) => (
                          <div key={opt.id} className="flex items-center gap-3">
                            <button type="button"
                              onClick={() => updateOption(qIdx, oIdx, 'is_correct', true)}
                              className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition ${
                                opt.is_correct
                                  ? 'bg-green-500 border-green-500'
                                  : 'border-slate-600 hover:border-green-500'
                              }`}>
                              {opt.is_correct && <Check size={11} className="text-white" />}
                            </button>
                            <input value={opt.text}
                              onChange={e => updateOption(qIdx, oIdx, 'text', e.target.value)}
                              placeholder={`Option ${String.fromCharCode(65 + oIdx)}`}
                              className="flex-1 bg-slate-800 border border-slate-700 text-white placeholder-slate-500 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-blue-500 transition"
                            />
                          </div>
                        ))}
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-slate-500">Points:</span>
                          <input type="number" min={0.5} step={0.5} value={q.points}
                            onChange={e => updateQuestion(qIdx, { points: parseFloat(e.target.value) || 1 })}
                            className="w-16 bg-slate-800 border border-slate-700 text-white rounded-lg px-2 py-1 text-xs focus:outline-none focus:border-blue-500 transition"
                          />
                        </div>
                        <input value={q.explanation}
                          onChange={e => updateQuestion(qIdx, { explanation: e.target.value })}
                          placeholder="Explication (optionnel)..."
                          className="flex-1 bg-slate-800 border border-slate-700 text-slate-400 rounded-lg px-3 py-1 text-xs focus:outline-none focus:border-blue-500 transition"
                        />
                        <button onClick={() => deleteQuestion(qIdx)}
                          className="text-slate-600 hover:text-red-400 transition p-1">
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  </div>
                </motion.div>
              ))
            )}
          </motion.div>
        )}

        {/* ── Tab: Paramètres ── */}
        {tab === 'settings' && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-4">
            {[
              {
                title: 'Afficher le score à l\'étudiant',
                desc: 'L\'étudiant voit son résultat après soumission',
                key: 'showScoreToStudent',
              },
              {
                title: 'Mélanger l\'ordre des questions',
                desc: 'Chaque étudiant reçoit les questions dans un ordre différent',
                key: 'randomizeQuestions',
              },
              {
                title: 'Activer l\'anti-triche',
                desc: 'Détection changement d\'onglet, log des activités suspectes',
                key: 'antiCheatEnabled',
              },
            ].map(setting => (
              <div key={setting.key} className="flex items-center justify-between bg-slate-900 border border-slate-800 rounded-2xl px-5 py-4">
                <div>
                  <p className="text-sm font-medium text-white">{setting.title}</p>
                  <p className="text-xs text-slate-500 mt-0.5">{setting.desc}</p>
                </div>
                <button
                  onClick={() => setExamData(prev => ({ ...prev, [setting.key]: !prev[setting.key] }))}
                  className={`w-11 h-6 rounded-full transition-colors ${
                    examData[setting.key] ? 'bg-blue-600' : 'bg-slate-700'
                  } relative`}
                >
                  <span className={`absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${
                    examData[setting.key] ? 'translate-x-5' : 'translate-x-0.5'
                  }`} />
                </button>
              </div>
            ))}

            <div className="bg-slate-900 border border-slate-800 rounded-2xl px-5 py-4">
              <label className="text-sm font-medium text-white">Note minimale de réussite (%)</label>
              <p className="text-xs text-slate-500 mt-0.5 mb-3">Laissez vide pour ne pas afficher Reçu/Refusé</p>
              <input type="number" min={0} max={100} value={examData.passingScore || ''}
                onChange={e => setExamData({ ...examData, passingScore: parseInt(e.target.value) || null })}
                placeholder="Ex: 50"
                className="w-32 bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-blue-500 transition"
              />
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
}
