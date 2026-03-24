# Smart City - version simple

Projet universitaire simple pour débuter en développement web.

## Fichiers
- `index.html` : structure du site
- `styles.css` : style du site
- `app.js` : logique côté navigateur (APIs, cartes, recherche, météo)
- `server.js` : petit serveur Node.js pour le chatbot Gemini
- `package.json` : dépendances du projet
- `.env.example` : exemple pour la clé Gemini

## APIs utilisées
- Vélib' : Paris Open Data
- Fontaines à boire : Paris Open Data
- Météo et qualité de l'air : Open-Meteo
- Chatbot : Gemini via `@google/genai`

## Installation
1. Ouvrir le dossier dans VS Code
2. Ouvrir un terminal dans le dossier
3. Lancer :
   npm install
4. Copier `.env.example` en `.env`
5. Mettre votre clé Gemini dans `.env`
6. Lancer :
   npm start
7. Ouvrir : http://localhost:3000

## Important
Le dossier `node_modules` n'est pas fourni. Il sera recréé automatiquement avec `npm install`.
