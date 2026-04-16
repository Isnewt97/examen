// src/App.jsx
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'react-hot-toast';
import { useAuthStore } from './store/authStore';

// Pages communes
import LoginPage from './pages/auth/LoginPage';
import RegisterPage from './pages/auth/RegisterPage';
import NotFoundPage from './pages/NotFoundPage';

// Pages professeur
import ProfessorDashboard from './pages/professor/Dashboard';
import ExamEditor from './pages/professor/ExamEditor';
import ExamMonitor from './pages/professor/ExamMonitor';
import ExamResults from './pages/professor/ExamResults';

// Pages étudiant
import StudentDashboard from './pages/student/Dashboard';
import ExamLobby from './pages/student/ExamLobby';
import ExamSession from './pages/student/ExamSession';
import ExamReview from './pages/student/ExamReview';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

// Guard routes
function PrivateRoute({ children, role }) {
  const { user, isAuthenticated } = useAuthStore();
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (role && user?.role !== role) {
    return <Navigate to={user?.role === 'professor' ? '/professor' : '/student'} replace />;
  }
  return children;
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Toaster
          position="top-right"
          toastOptions={{
            duration: 4000,
            style: {
              background: '#1E293B',
              color: '#F8FAFC',
              borderRadius: '12px',
              fontSize: '14px',
              fontFamily: "'DM Sans', sans-serif",
            },
          }}
        />
        <Routes>
          {/* Public */}
          <Route path="/" element={<Navigate to="/login" replace />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

          {/* Professeur */}
          <Route path="/professor" element={
            <PrivateRoute role="professor"><ProfessorDashboard /></PrivateRoute>
          } />
          <Route path="/professor/exam/new" element={
            <PrivateRoute role="professor"><ExamEditor /></PrivateRoute>
          } />
          <Route path="/professor/exam/:id/edit" element={
            <PrivateRoute role="professor"><ExamEditor /></PrivateRoute>
          } />
          <Route path="/professor/exam/:id/monitor" element={
            <PrivateRoute role="professor"><ExamMonitor /></PrivateRoute>
          } />
          <Route path="/professor/exam/:id/results" element={
            <PrivateRoute role="professor"><ExamResults /></PrivateRoute>
          } />

          {/* Étudiant */}
          <Route path="/student" element={
            <PrivateRoute role="student"><StudentDashboard /></PrivateRoute>
          } />
          <Route path="/student/exam/:code" element={
            <PrivateRoute role="student"><ExamLobby /></PrivateRoute>
          } />
          <Route path="/student/exam/:examId/session" element={
            <PrivateRoute role="student"><ExamSession /></PrivateRoute>
          } />
          <Route path="/student/exam/:examId/review" element={
            <PrivateRoute role="student"><ExamReview /></PrivateRoute>
          } />

          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
