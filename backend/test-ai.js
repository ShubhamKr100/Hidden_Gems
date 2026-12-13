require('dotenv').config();
const { GoogleGenAI } = require('@google/genai');

async function checkModel() {
  const apiKey = process.env.GEMINI_API_KEY;
  const modelName = process.env.GEMINI_GENERATION_MODEL || 'gemini-3.1-flash-lite';

  if (!apiKey) {
    console.log('GEMINI_API_KEY is missing from .env');
    return;
  }

  const genAI = new GoogleGenAI({ apiKey });

  try {
    const response = await genAI.models.generateContent({
      model: modelName,
      contents: 'Hello, are you working?',
    });
    console.log(`SUCCESS: ${modelName} is working.`);
    console.log('Response:', response.text);
  } catch (error) {
    console.error(`FAILED: ${modelName}`);
    console.error(error.message.split('[')[0]);
  }
}

checkModel();
