// src/pages/NotFoundPage.jsx
import { Link } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';

export default function NotFoundPage() {
  const { user } = useAuthStore();
  const home = user?.role === 'professor' ? '/professor' : user ? '/student' : '/login';
  return (
    <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center">
      <div className="text-center">
        <p className="text-8xl font-bold text-slate-800 mb-4">404</p>
        <h1 className="text-2xl font-bold text-white mb-2">Page introuvable</h1>
        <p className="text-slate-500 mb-6">Cette page n'existe pas ou a été déplacée.</p>
        <Link to={home} className="bg-blue-600 hover:bg-blue-500 text-white px-6 py-3 rounded-xl transition font-medium">
          Retour à l'accueil
        </Link>
      </div>
    </div>
  );
}
