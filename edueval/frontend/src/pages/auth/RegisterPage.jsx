// ═══════════════════════════════════════════════════════════
// src/pages/auth/RegisterPage.jsx
// ═══════════════════════════════════════════════════════════
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { BookOpen, User, Mail, Lock, ArrowRight } from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import toast from 'react-hot-toast';

export function RegisterPage() {
  const [form, setForm] = useState({ firstName: '', lastName: '', email: '', password: '', role: 'student', institution: '' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const { register } = useAuthStore();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const user = await register(form);
      toast.success('Compte créé !');
      navigate(user.role === 'professor' ? '/professor' : '/student');
    } catch (err) {
      setError(err.response?.data?.error || 'Erreur lors de l\'inscription');
    } finally { setLoading(false); }
  };

  const F = ({ label, name, type = 'text', placeholder, icon: Icon }) => (
    <div>
      <label className="text-xs font-medium text-slate-400 uppercase tracking-wider mb-1.5 block">{label}</label>
      <div className="relative">
        {Icon && <Icon size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />}
        <input type={type} value={form[name]} onChange={e => setForm({ ...form, [name]: e.target.value })}
          required placeholder={placeholder}
          className={`w-full bg-slate-800 border border-slate-700 text-white placeholder-slate-500 rounded-xl ${Icon ? 'pl-10' : 'pl-4'} pr-4 py-3 text-sm focus:outline-none focus:border-blue-500 transition`}
        />
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4 relative overflow-hidden">
      <div className="absolute top-[-20%] right-[-10%] w-96 h-96 bg-blue-600/15 rounded-full blur-3xl" />
      <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-3 mb-3">
            <div className="w-11 h-11 bg-blue-600 rounded-xl flex items-center justify-center">
              <BookOpen size={22} className="text-white" />
            </div>
            <span className="text-2xl font-bold text-white">EduEval</span>
          </div>
          <p className="text-slate-400 text-sm">Créer un compte</p>
        </div>
        <div className="bg-slate-900/80 backdrop-blur-xl border border-slate-800 rounded-2xl p-7 shadow-2xl">
          {error && <div className="bg-red-500/10 border border-red-500/30 text-red-400 rounded-xl p-3 mb-4 text-sm">{error}</div>}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <F label="Prénom" name="firstName" placeholder="Jean" icon={User} />
              <F label="Nom" name="lastName" placeholder="Dupont" />
            </div>
            <F label="Email" name="email" type="email" placeholder="jean@exemple.com" icon={Mail} />
            <F label="Mot de passe" name="password" type="password" placeholder="••••••••" icon={Lock} />
            <div>
              <label className="text-xs font-medium text-slate-400 uppercase tracking-wider mb-1.5 block">Je suis</label>
              <div className="grid grid-cols-2 gap-2">
                {[{ v: 'student', l: '👨‍🎓 Étudiant' }, { v: 'professor', l: '👨‍🏫 Professeur' }].map(r => (
                  <button key={r.v} type="button" onClick={() => setForm({ ...form, role: r.v })}
                    className={`py-2.5 text-sm font-medium rounded-xl border transition ${form.role === r.v ? 'bg-blue-600 border-blue-600 text-white' : 'bg-slate-800 border-slate-700 text-slate-400 hover:border-slate-600'}`}>
                    {r.l}
                  </button>
                ))}
              </div>
            </div>
            <F label="Établissement (optionnel)" name="institution" placeholder="Université Paris..." />
            <button type="submit" disabled={loading}
              className="w-full bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-medium rounded-xl py-3 flex items-center justify-center gap-2 transition shadow-lg shadow-blue-600/30">
              {loading ? <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <><span>Créer mon compte</span><ArrowRight size={16} /></>}
            </button>
          </form>
          <div className="mt-5 pt-5 border-t border-slate-800 text-center text-sm text-slate-500">
            Déjà un compte ?{' '}
            <Link to="/login" className="text-blue-400 hover:text-blue-300 font-medium">Se connecter</Link>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

export default RegisterPage;
