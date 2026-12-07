const fs = require('fs');
const path = require('path');
const OpenAI = require('openai');

const PROMPT_VERSION = 'triage-v1';
const PROMPT_PATH = path.join(__dirname, '..', '..', 'prompts', `${PROMPT_VERSION}.md`);
const SYSTEM_PROMPT = fs.readFileSync(PROMPT_PATH, 'utf8');

function createLlmClient() {
  return new OpenAI({
    baseURL: process.env.LLM_BASE_URL || 'https://openrouter.ai/api/v1',
    apiKey: process.env.LLM_API_KEY,
  });
}

async function callModel(text) {
  const client = createLlmClient();
  const model = process.env.LLM_MODEL || 'openrouter/free';

  const response = await client.chat.completions.create({
    model,
    temperature: 0.1,
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: JSON.stringify({ text }) },
    ],
  });

  const content = response.choices?.[0]?.message?.content;
  return { rawText: typeof content === 'string' ? content : '', model, response };
}

module.exports = { PROMPT_VERSION, SYSTEM_PROMPT, callModel };
