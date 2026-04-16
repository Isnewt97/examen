// src/services/socketService.js
import { io } from 'socket.io-client';

let socket = null;

export function connectSocket(token) {
  if (socket?.connected) return socket;

  socket = io(import.meta.env.VITE_WS_URL || '', {
    auth: { token },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionDelay: 1000,
    reconnectionAttempts: 10,
  });

  socket.on('connect', () => console.log('🔌 WebSocket connecté'));
  socket.on('disconnect', (reason) => console.log('🔌 WebSocket déconnecté:', reason));
  socket.on('connect_error', (err) => console.error('WebSocket erreur:', err.message));

  return socket;
}

export function getSocket() { return socket; }

export function disconnectSocket() {
  if (socket) { socket.disconnect(); socket = null; }
}

// ── Professeur : surveiller un examen ─────────────────────────
export function watchExam(examId, handlers) {
  if (!socket) return;
  socket.emit('professor:watch_exam', { examId });
  if (handlers.onStudentJoined) socket.on('exam:student_joined', handlers.onStudentJoined);
  if (handlers.onProgress) socket.on('exam:student_progress', handlers.onProgress);
  if (handlers.onSubmitted) socket.on('exam:student_submitted', handlers.onSubmitted);
  if (handlers.onSuspicious) socket.on('exam:suspicious_activity', handlers.onSuspicious);
}

export function unwatchExam(examId) {
  if (!socket) return;
  socket.emit('professor:leave_exam', { examId });
  ['exam:student_joined', 'exam:student_progress', 'exam:student_submitted', 'exam:suspicious_activity']
    .forEach(e => socket.off(e));
}

// ── Étudiant : rejoindre une session ──────────────────────────
export function joinExamSession(examId, submissionId, handlers) {
  if (!socket) return;
  socket.emit('student:join_exam', { examId, submissionId });
  if (handlers.onTimeWarning) socket.on('exam:time_warning', handlers.onTimeWarning);
  if (handlers.onForceSubmit) socket.on('exam:force_submit', handlers.onForceSubmit);
}

export function leaveExamSession() {
  if (!socket) return;
  ['exam:time_warning', 'exam:force_submit'].forEach(e => socket.off(e));
}
