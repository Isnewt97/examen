# 🎓 EduEval — Plateforme d'Évaluation Étudiants

> Plateforme web complète de création et gestion d'évaluations en ligne, avec suivi en temps réel, correction automatique et export des résultats.

[![Node.js](https://img.shields.io/badge/Node.js-20+-green)](https://nodejs.org)
[![React](https://img.shields.io/badge/React-18+-blue)](https://reactjs.org)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-15+-blue)](https://postgresql.org)
[![License](https://img.shields.io/badge/License-MIT-yellow)](LICENSE)

---

## 📋 Table des matières

- [Architecture](#architecture)
- [Fonctionnalités](#fonctionnalités)
- [Installation](#installation)
- [Configuration](#configuration)
- [Déploiement](#déploiement)
- [Guide d'utilisation](#guide-dutilisation)
- [API Reference](#api-reference)
- [Améliorations futures](#améliorations-futures)

---

## 🏗️ Architecture

```
edueval/
├── backend/                  # API Node.js/Express
│   ├── src/
│   │   ├── config/           # Config DB, JWT, etc.
│   │   ├── controllers/      # Logique métier
│   │   ├── middleware/       # Auth, validation, rate-limiting
│   │   ├── models/           # Modèles Sequelize (PostgreSQL)
│   │   ├── routes/           # Routes API REST
│   │   ├── services/         # Services (PDF, AI, WebSocket)
│   │   └── utils/            # Helpers
│   ├── uploads/              # Fichiers PDF uploadés
│   ├── .env.example
│   └── package.json
│
├── frontend/                 # App React
│   ├── src/
│   │   ├── components/       # Composants réutilisables
│   │   ├── pages/            # Pages (Professor, Student)
│   │   ├── hooks/            # Custom hooks
│   │   ├── store/            # State management (Zustand)
│   │   ├── services/         # API calls, WebSocket
│   │   └── utils/
│   └── package.json
│
├── docker-compose.yml        # Orchestration Docker
├── nginx.conf                # Reverse proxy
└── README.md
```

### Stack technique

| Couche | Technologie | Justification |
|--------|-------------|---------------|
| Frontend | React 18 + Vite | Performance, HMR, écosystème |
| UI | Tailwind CSS + shadcn/ui | Rapidité, cohérence |
| State | Zustand | Léger, simple, performant |
| Backend | Node.js + Express | Async I/O, scalable |
| Temps réel | Socket.io | WebSockets avec fallback |
| Base de données | PostgreSQL 15 | ACID, JSON, relations |
| ORM | Sequelize | Migrations, associations |
| Auth | JWT + Refresh Tokens | Stateless, sécurisé |
| PDF parsing | pdf-parse + OpenAI API | Extraction + génération QCM |
| PDF export | PDFKit | Génération côté serveur |
| Cache | Redis | Sessions, rate limiting |
| Queue | Bull (Redis) | Jobs asynchrones |
| Reverse proxy | Nginx | Load balancing, SSL |
| Container | Docker + Docker Compose | Portabilité, déploiement |

---

## ✨ Fonctionnalités

### 👨‍🏫 Professeur
- ✅ Authentification JWT sécurisée
- ✅ Tableau de bord avec statistiques
- ✅ Import PDF → génération QCM automatique (IA)
- ✅ Éditeur QCM manuel
- ✅ Code d'accès unique par épreuve
- ✅ Suivi temps réel des étudiants (WebSocket)
- ✅ Correction automatique
- ✅ Export résultats PDF professionnel
- ✅ Historique des évaluations
- ✅ Statistiques avancées (moyenne, écart-type, classement)

### 👨‍🎓 Étudiant
- ✅ Inscription / connexion sécurisée
- ✅ Accès par code d'épreuve
- ✅ Interface QCM responsive
- ✅ Timer configurable avec auto-submit
- ✅ Affichage score (si activé par prof)
- ✅ Mode examen sécurisé (anti-triche)

### 🛡️ Sécurité & Anti-triche
- ✅ Détection changement d'onglet/fenêtre
- ✅ Désactivation copier-coller
- ✅ Limitation tentatives de connexion (rate limiting)
- ✅ Token d'examen à usage unique
- ✅ Logs d'activité suspecte

---

## 🚀 Installation

### Prérequis
- Node.js 20+
- Docker & Docker Compose
- Git

### 1. Cloner le projet
```bash
git clone https://github.com/votre-username/edueval.git
cd edueval
```

### 2. Configuration
```bash
# Backend
cp backend/.env.example backend/.env
# Éditer backend/.env avec vos valeurs

# Frontend
cp frontend/.env.example frontend/.env
```

### 3. Démarrage avec Docker (recommandé)
```bash
docker-compose up --build
```

L'application sera disponible sur :
- Frontend : http://localhost:3000
- Backend API : http://localhost:5000
- pgAdmin : http://localhost:5050

### 4. Démarrage manuel (développement)
```bash
# Base de données
docker-compose up -d postgres redis

# Backend
cd backend
npm install
npm run db:migrate
npm run db:seed    # Données de démo
npm run dev

# Frontend (nouveau terminal)
cd frontend
npm install
npm run dev
```

---

## ⚙️ Configuration

### Variables d'environnement backend (`backend/.env`)

```env
# Serveur
NODE_ENV=development
PORT=5000

# Base de données
DB_HOST=localhost
DB_PORT=5432
DB_NAME=edueval
DB_USER=edueval_user
DB_PASSWORD=votre_mot_de_passe_secure

# Redis
REDIS_URL=redis://localhost:6379

# JWT
JWT_SECRET=votre_secret_jwt_tres_long_et_aleatoire
JWT_EXPIRES_IN=15m
JWT_REFRESH_SECRET=votre_refresh_secret
JWT_REFRESH_EXPIRES_IN=7d

# OpenAI (pour génération QCM)
OPENAI_API_KEY=sk-...

# Email (notifications)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=votre@email.com
SMTP_PASS=votre_mot_de_passe

# Upload
MAX_FILE_SIZE=10485760  # 10MB
UPLOAD_DIR=./uploads

# Frontend URL (CORS)
FRONTEND_URL=http://localhost:3000
```

---

## 📖 Guide d'utilisation

### Créer une évaluation (Professeur)

1. **Connexion** → Dashboard professeur
2. **Nouvelle évaluation** → Remplir titre, durée, options
3. **Importer PDF** → L'IA génère les QCM automatiquement
4. **Réviser/Modifier** → Ajuster questions et réponses
5. **Publier** → Un code unique est généré (ex: `MATH-2024-XK7P`)
6. **Partager** le code aux étudiants
7. **Suivre** en temps réel depuis le tableau de bord

### Passer une évaluation (Étudiant)

1. **Connexion** → Interface étudiant
2. **Entrer le code** de l'épreuve
3. **Démarrer** → Timer se lance
4. **Répondre** aux questions
5. **Soumettre** manuellement ou soumission automatique à la fin du temps
6. **Voir le score** (si activé par le professeur)

---

## 📡 API Reference

### Authentification
```
POST /api/auth/register     - Inscription
POST /api/auth/login        - Connexion
POST /api/auth/refresh      - Refresh token
POST /api/auth/logout       - Déconnexion
```

### Évaluations
```
GET    /api/exams            - Liste des évaluations (prof)
POST   /api/exams            - Créer une évaluation
GET    /api/exams/:id        - Détails d'une évaluation
PUT    /api/exams/:id        - Modifier
DELETE /api/exams/:id        - Supprimer
POST   /api/exams/:id/publish - Publier
GET    /api/exams/code/:code  - Accès étudiant par code
```

### Questions
```
POST   /api/exams/:id/questions      - Ajouter question
PUT    /api/questions/:id            - Modifier question
DELETE /api/questions/:id            - Supprimer question
POST   /api/exams/:id/import-pdf     - Import + génération IA
```

### Soumissions
```
POST   /api/submissions              - Soumettre une copie
GET    /api/submissions/:examId      - Résultats d'une évaluation
GET    /api/submissions/:id/export   - Export PDF
```

### WebSocket Events
```
# Professeur (room: exam:{examId})
exam:student_joined    - Étudiant a rejoint
exam:student_progress  - Progression mise à jour
exam:student_submitted - Copie soumise

# Étudiant
exam:time_warning      - Avertissement temps
exam:force_submit      - Soumission forcée
```

---

## 🔮 Améliorations futures

### Court terme
- [ ] Support questions ouvertes (correction IA)
- [ ] Import depuis Google Forms / Moodle
- [ ] Application mobile React Native
- [ ] Authentification OAuth (Google, Microsoft)

### Moyen terme
- [ ] Banque de questions réutilisables
- [ ] Génération aléatoire de QCM par thème
- [ ] Proctoring avancé (webcam, IA détection fraude)
- [ ] Analytics approfondis par compétence
- [ ] Intégration LMS (Moodle, Canvas)

### Long terme
- [ ] Multi-tenant (plusieurs établissements)
- [ ] Questions interactives (code, dessin, audio)
- [ ] Certificats automatiques
- [ ] Marketplace de QCM entre enseignants

---

## 🤝 Contribution

1. Fork le projet
2. Créer une branche (`git checkout -b feature/ma-fonctionnalite`)
3. Commit (`git commit -m 'feat: ajouter ma fonctionnalité'`)
4. Push (`git push origin feature/ma-fonctionnalite`)
5. Ouvrir une Pull Request

### Conventions de commit
- `feat:` Nouvelle fonctionnalité
- `fix:` Correction de bug
- `docs:` Documentation
- `refactor:` Refactoring
- `test:` Tests
- `chore:` Maintenance

---

## 📄 Licence

MIT © 2024 EduEval
