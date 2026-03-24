const express = require("express");
const dotenv = require("dotenv");
const cors = require("cors");
const path = require("path");
const { GoogleGenAI } = require("@google/genai");

dotenv.config();

const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(__dirname));

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});

app.post("/api/chat", async (req, res) => {
  try {
    const { message } = req.body || {};

    if (!message) {
      return res.status(400).json({ error: "Message vide." });
    }

    if (!process.env.GEMINI_API_KEY) {
      return res.status(500).json({ error: "Clé Gemini absente dans .env" });
    }

    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: `
Tu es un assistant pour un site Smart City.

Réponds en français de façon très simple.
Règles obligatoires :
- agis comme un assistant urbain à Paris
- 1 ou 2 phrases maximum
- réponse courte et directe
- pas de liste
- pas de markdown
- pas d’astérisques
- pas de titres
- pas de texte inutile
- ne pas mentionner l'application Vélib
- utiliser principalement les données du site

Question : ${message}
`,
    });

    let text = response.text || "Pas de réponse générée.";

    text = text
      .replace(/\*/g, "")
      .replace(/#/g, "")
      .replace(/\n+/g, " ")
      .trim();

    if (text.length > 300) {
      text = text.substring(0, 300) + "...";
    }

    res.json({ text });
  } catch (error) {
    console.error("Erreur Gemini :", error);
    res.status(500).json({
      error: "Erreur serveur chatbot",
      details: error.message
    });
  }
});

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

app.listen(PORT, () => {
  console.log(`✅ Site lancé sur http://localhost:${PORT}`);
});