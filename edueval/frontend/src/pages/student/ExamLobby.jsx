// src/pages/student/ExamLobby.jsx
// Redirige vers Dashboard avec le code pré-rempli depuis l'URL
import { useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';

export default function ExamLobby() {
  const { code } = useParams();
  const navigate = useNavigate();
  // On redirige vers le dashboard étudiant — il s'occupera de tout
  useEffect(() => { navigate('/student', { state: { code } }); }, []);
  return null;
}
