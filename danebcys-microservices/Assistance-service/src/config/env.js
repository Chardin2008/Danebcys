// Variables obligatoires — avertissement si manquantes au démarrage
const requiredVars = [
  'MONGO_URI',
  'MONGO_DB_NAME',
  'AUTH_SERVICE_URL',
  'INTER_SERVICE_KEY'
];

for (const key of requiredVars) {
  if (!process.env[key]) {
    console.warn(`[env] Variable manquante: ${key}`);
  }
}

// Config du microservice (port, Mongo, auth, email, rate limit)
module.exports = {
  PORT: parseInt(process.env.PORT, 10) || 3007,
  NODE_ENV: process.env.NODE_ENV || 'development',

  MONGO_URI: process.env.MONGO_URI,
  MONGO_DB_NAME: process.env.MONGO_DB_NAME || 'danebcys',

  AUTH_SERVICE_URL: process.env.AUTH_SERVICE_URL || 'http://localhost:3001',
  INTER_SERVICE_KEY: process.env.INTER_SERVICE_KEY,

  GEMINI_API_KEY: process.env.GEMINI_API_KEY,
  EMAIL_USER: process.env.EMAIL_USER,
  EMAIL_PASS: process.env.EMAIL_PASS,
  ASSISTANCE_EMAIL: process.env.ASSISTANCE_EMAIL || 'angoularaphael05@gmail.com',

  RATE_LIMIT_WINDOW_MS: parseInt(process.env.RATE_LIMIT_WINDOW_MS, 10) || 900000,
  RATE_LIMIT_MAX_REQUESTS: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS, 10) || 100
};
