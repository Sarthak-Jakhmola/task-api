const express = require('express');
const { triageInputSchema, triageOutputSchema, STUB_TRIAGE_OUTPUT } = require('../llm/schema');
const {
  triageWithLlm,
  ValidationQuarantineError,
  LlmTimeoutError,
  LlmProviderError,
} = require('../llm/client');

const router = express.Router();

const KILL_SWITCH_FALLBACK = {
  category: 'other',
  urgency: 'normal',
  confidence: 0,
  reason: 'LLM kill switch active; defaulted to manual review.',
};

router.post('/triage', async (req, res, next) => {
  try {
    const parsedInput = triageInputSchema.safeParse(req.body || {});
    if (!parsedInput.success) {
      const issue = parsedInput.error.issues[0];
      const field = issue.path && issue.path.length > 0 ? issue.path.join('.') : 'text';
      return res.status(400).json({
        error: `Invalid field "${field}": ${issue.message}`,
      });
    }

    if (process.env.LLM_ENABLED === 'false') {
      return res.status(200).json(triageOutputSchema.parse(KILL_SWITCH_FALLBACK));
    }

    if (process.env.LLM_STUB === '1') {
      return res.status(200).json(triageOutputSchema.parse(STUB_TRIAGE_OUTPUT));
    }

    const result = await triageWithLlm(parsedInput.data.text);
    return res.status(200).json(result);
  } catch (err) {
    if (err instanceof ValidationQuarantineError) {
      return res.status(422).json({ error: err.message });
    }
    if (err instanceof LlmTimeoutError) {
      return res.status(504).json({ error: err.message });
    }
    if (err instanceof LlmProviderError) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    return next(err);
  }
});

module.exports = router;
