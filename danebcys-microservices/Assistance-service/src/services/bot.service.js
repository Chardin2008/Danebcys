// Logique du chatbot : réponses automatiques et escalade
const path = require('path');
const fs = require('fs');

// Fichier JSON des sujets du chatbot
const TOPICS_PATH = path.join(__dirname, '../../data/chatbot-topics.json');

// Cache des données du chatbot
let dataCache = null;

// Charge chatbot-topics.json en mémoire
function loadData() {
  if (dataCache) return dataCache;
  try {
    const raw = fs.readFileSync(TOPICS_PATH, 'utf8');
    dataCache = JSON.parse(raw);
    return dataCache;
  } catch (err) {
    console.warn('[bot] Impossible de charger chatbot-topics.json:', err.message);
    dataCache = { greeting: 'Bonjour !', categories: [], notListedLabel: "Mon problème n'est pas répertorié" };
    return dataCache;
  }
}

// Écran d'accueil du chatbot
function getStart() {
  const data = loadData();
  const buttons = (data.categories || []).map(c => ({ id: c.id, label: c.label, type: 'category' }));
  buttons.push({ id: 'not_listed', label: data.notListedLabel || "Mon problème n'est pas répertorié", type: 'not_listed' });
  return {
    message: data.greeting || 'Bonjour ! Comment puis-je vous aider ?',
    buttons
  };
}

// Sous-sujets d'une catégorie
function getCategory(categoryId) {
  const data = loadData();
  const cat = (data.categories || []).find(c => c.id === categoryId);
  if (!cat) return null;
  const buttons = (cat.topics || []).map(t => ({ id: t.id, label: t.label, type: 'topic' }));
  return {
    message: cat.message || 'Choisissez :',
    buttons
  };
}

// Réponse FAQ d'un sujet
function getTopic(topicId) {
  const data = loadData();
  for (const cat of data.categories || []) {
    const topic = (cat.topics || []).find(t => t.id === topicId);
    if (topic) {
      return {
        message: topic.answer,
        askSatisfaction: true,
        buttons: [
          { id: 'satisfied', label: 'Oui', type: 'satisfied' },
          { id: 'not_satisfied', label: 'Non', type: 'not_satisfied' }
        ]
      };
    }
  }
  return null;
}

// Invitation à créer un ticket si le bot ne résout pas le problème
const FORM_INVITATION = "Remplissez le formulaire ci-dessous pour créer un ticket. Notre équipe vous répondra par email sous 24h.";

// Pilote le flux conversationnel du chatbot
function chatWithBot(body) {
  const { step, categoryId, topicId, satisfied } = body;

  // Démarrage
  if (!step || step === 'start') {
    const start = getStart();
    return { source: 'bot', ...start };
  }

  // Catégorie choisie → sous-sujets
  if (step === 'category' && categoryId) {
    const result = getCategory(categoryId);
    if (result) return { source: 'bot', ...result };
  }

  // Sujet choisi → réponse
  if (step === 'topic' && topicId) {
    const result = getTopic(topicId);
    if (result) return { source: 'bot', ...result };
  }

  // Pas satisfait ou problème non répertorié
  if (step === 'not_listed' || (step === 'satisfied' && satisfied === false)) {
    return {
      source: 'bot',
      message: FORM_INVITATION,
      suggestion: 'create_ticket'
    };
  }

  // Satisfait
  if (step === 'satisfied' && satisfied === true) {
    return {
      source: 'bot',
      message: "Parfait ! N'hésitez pas si vous avez d'autres questions."
    };
  }

  return { source: 'bot', message: "Choisissez une option ci-dessus.", buttons: getStart().buttons };
}

module.exports = { getStart, getCategory, getTopic, chatWithBot, loadData };
