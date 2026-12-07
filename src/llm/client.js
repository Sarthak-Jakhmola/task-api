const fs = require('fs');
const path = require('path');
const OpenAI = require('openai');
const { triageOutputSchema } = require('./schema');

const PROMPT_VERSION = 'triage-v1';
const PROMPT_PATH = path.join(__dirname, '..', '..', 'prompts', `${PROMPT_VERSION}.md`);
const QUARANTINE_PATH = path.join(__dirname, '..', '..', 'logs', 'quarantine.jsonl');
const SYSTEM_PROMPT = fs.readFileSync(PROMPT_PATH, 'utf8');

class ValidationQuarantineError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ValidationQuarantineError';
    this.statusCode = 422;
  }
}

function createLlmClient() {
  return new OpenAI({
    baseURL: process.env.LLM_BASE_URL || 'https://openrouter.ai/api/v1',
    apiKey: process.env.LLM_API_KEY,
  });
}

function extractJsonText(rawText) {
  const trimmed = String(rawText || '').trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;

  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return candidate.slice(firstBrace, lastBrace + 1);
  }
  return candidate;
}

function parseAndValidate(rawText) {
  let parsed;
  try {
    parsed = JSON.parse(extractJsonText(rawText));
  } catch (err) {
    return { ok: false, error: `Invalid JSON: ${err.message}` };
  }

  const validated = triageOutputSchema.safeParse(parsed);
  if (!validated.success) {
    const details = validated.error.issues
      .map((issue) => `${issue.path.join('.') || 'root'}: ${issue.message}`)
      .join('; ');
    return { ok: false, error: `Schema validation failed: ${details}` };
  }

  return { ok: true, data: validated.data };
}

function writeQuarantineLog({ input, error, rawOutput, model }) {
  fs.mkdirSync(path.dirname(QUARANTINE_PATH), { recursive: true });
  const entry = {
    timestamp: new Date().toISOString(),
    prompt_version: PROMPT_VERSION,
    model,
    input,
    error,
    raw_output: rawOutput,
  };
  fs.appendFileSync(QUARANTINE_PATH, `${JSON.stringify(entry)}\n`, 'utf8');
}

async function runChatCompletion(client, model, messages) {
  const response = await client.chat.completions.create({
    model,
    temperature: 0.1,
    messages,
  });
  const content = response.choices?.[0]?.message?.content;
  return { rawText: typeof content === 'string' ? content : '', response };
}

async function triageWithLlm(text) {
  const client = createLlmClient();
  const model = process.env.LLM_MODEL || 'openrouter/free';
  const baseMessages = [
    { role: 'system', content: SYSTEM_PROMPT },
    { role: 'user', content: JSON.stringify({ text }) },
  ];

  const firstAttempt = await runChatCompletion(client, model, baseMessages);
  const firstCheck = parseAndValidate(firstAttempt.rawText);
  if (firstCheck.ok) {
    return firstCheck.data;
  }

  const repairMessages = [
    ...baseMessages,
    { role: 'assistant', content: firstAttempt.rawText },
    {
      role: 'user',
      content: `Validation error: ${firstCheck.error}\nYour previous answer was rejected for this reason. Return only corrected JSON matching the schema.`,
    },
  ];

  const repairAttempt = await runChatCompletion(client, model, repairMessages);
  const repairCheck = parseAndValidate(repairAttempt.rawText);
  if (repairCheck.ok) {
    return repairCheck.data;
  }

  writeQuarantineLog({
    input: text,
    error: repairCheck.error,
    rawOutput: repairAttempt.rawText,
    model,
  });

  throw new ValidationQuarantineError('Model output failed schema validation after repair attempt.');
}

module.exports = {
  PROMPT_VERSION,
  SYSTEM_PROMPT,
  ValidationQuarantineError,
  extractJsonText,
  parseAndValidate,
  writeQuarantineLog,
  triageWithLlm,
};
