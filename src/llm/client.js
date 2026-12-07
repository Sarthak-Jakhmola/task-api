const fs = require('fs');
const path = require('path');
const OpenAI = require('openai');
const { triageOutputSchema } = require('./schema');

const PROMPT_VERSION = 'triage-v1';
const PROMPT_PATH = path.join(__dirname, '..', '..', 'prompts', `${PROMPT_VERSION}.md`);
const QUARANTINE_PATH = path.join(__dirname, '..', '..', 'logs', 'quarantine.jsonl');
const SYSTEM_PROMPT = fs.readFileSync(PROMPT_PATH, 'utf8');

const LLM_TIMEOUT_MS = 30000;
const MAX_RETRY_ATTEMPTS = 3;
const BASE_BACKOFF_MS = 1000;

class ValidationQuarantineError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ValidationQuarantineError';
    this.statusCode = 422;
  }
}

class LlmTimeoutError extends Error {
  constructor(message) {
    super(message);
    this.name = 'LlmTimeoutError';
    this.statusCode = 504;
  }
}

class LlmProviderError extends Error {
  constructor(message, statusCode = 502) {
    super(message);
    this.name = 'LlmProviderError';
    this.statusCode = statusCode;
  }
}

function createLlmClient() {
  return new OpenAI({
    baseURL: process.env.LLM_BASE_URL || 'https://openrouter.ai/api/v1',
    apiKey: process.env.LLM_API_KEY,
    timeout: LLM_TIMEOUT_MS,
    maxRetries: 0,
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

function isTimeoutError(err) {
  if (!err) return false;
  if (err.name === 'APIConnectionTimeoutError' || err.name === 'AbortError') return true;
  if (err.code === 'ETIMEDOUT' || err.code === 'ESOCKETTIMEDOUT') return true;
  if (err.status === 408) return true;
  return typeof err.message === 'string' && err.message.toLowerCase().includes('timed out');
}

function isRetryableError(err) {
  if (isTimeoutError(err)) return true;
  const status = err && typeof err.status === 'number' ? err.status : null;
  if (status === 400 || status === 401 || status === 403 || status === 404) {
    return false;
  }
  if (status === 429 || (status !== null && status >= 500)) {
    return true;
  }
  return false;
}

function getHeaderValue(headers, name) {
  if (!headers) return null;
  if (typeof headers.get === 'function') {
    return headers.get(name);
  }
  const target = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === target) {
      return value;
    }
  }
  return null;
}

function parseRetryAfterMs(headers) {
  const retryAfter = getHeaderValue(headers, 'retry-after');
  if (!retryAfter) return null;

  const seconds = Number(retryAfter);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.round(seconds * 1000);
  }

  const dateMs = Date.parse(retryAfter);
  if (!Number.isNaN(dateMs)) {
    return Math.max(0, dateMs - Date.now());
  }
  return null;
}

function computeRetryDelayMs(attempt, err) {
  if (err && err.status === 429) {
    const retryAfterMs = parseRetryAfterMs(err.headers);
    if (retryAfterMs !== null) {
      return retryAfterMs;
    }
  }
  const exponential = BASE_BACKOFF_MS * Math.pow(2, attempt - 1);
  const jitter = Math.floor(Math.random() * 250);
  return exponential + jitter;
}

function logLlmCall({ model, inputTokens, outputTokens, durationMs, repaired }) {
  console.log(
    JSON.stringify({
      event: 'llm_call',
      prompt_version: PROMPT_VERSION,
      model,
      input_tokens: inputTokens,
      output_tokens: outputTokens,
      duration_ms: durationMs,
      repaired,
    })
  );
}

async function runChatCompletion(client, model, messages, repaired) {
  for (let attempt = 1; attempt <= MAX_RETRY_ATTEMPTS; attempt++) {
    const startedAt = Date.now();
    try {
      const response = await client.chat.completions.create({
        model,
        temperature: 0.1,
        messages,
      });

      logLlmCall({
        model,
        inputTokens: response.usage?.prompt_tokens ?? 0,
        outputTokens: response.usage?.completion_tokens ?? 0,
        durationMs: Date.now() - startedAt,
        repaired,
      });

      const content = response.choices?.[0]?.message?.content;
      return { rawText: typeof content === 'string' ? content : '', response };
    } catch (err) {
      const canRetry = attempt < MAX_RETRY_ATTEMPTS && isRetryableError(err);
      if (canRetry) {
        const waitMs = computeRetryDelayMs(attempt, err);
        await new Promise((resolve) => setTimeout(resolve, waitMs));
        continue;
      }

      if (isTimeoutError(err)) {
        throw new LlmTimeoutError('LLM request timed out after 30s.');
      }

      const status = typeof err?.status === 'number' ? err.status : 502;
      throw new LlmProviderError(`LLM provider error (status ${status}).`, 502);
    }
  }
}

async function triageWithLlm(text) {
  if (!process.env.LLM_API_KEY) {
    throw new LlmProviderError('LLM_API_KEY is not configured.', 503);
  }

  const client = createLlmClient();
  const model = process.env.LLM_MODEL || 'openrouter/free';
  const baseMessages = [
    { role: 'system', content: SYSTEM_PROMPT },
    { role: 'user', content: JSON.stringify({ text }) },
  ];

  const firstAttempt = await runChatCompletion(client, model, baseMessages, false);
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

  const repairAttempt = await runChatCompletion(client, model, repairMessages, true);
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
  LLM_TIMEOUT_MS,
  MAX_RETRY_ATTEMPTS,
  SYSTEM_PROMPT,
  ValidationQuarantineError,
  LlmTimeoutError,
  LlmProviderError,
  extractJsonText,
  parseAndValidate,
  isRetryableError,
  isTimeoutError,
  parseRetryAfterMs,
  writeQuarantineLog,
  triageWithLlm,
};
