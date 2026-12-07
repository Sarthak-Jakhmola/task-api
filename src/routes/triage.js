const express = require('express');
const { triageInputSchema, triageOutputSchema, STUB_TRIAGE_OUTPUT } = require('../llm/schema');

const router = express.Router();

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

    if (process.env.LLM_STUB === '1') {
      const validatedStub = triageOutputSchema.parse(STUB_TRIAGE_OUTPUT);
      return res.status(200).json(validatedStub);
    }

    return res.status(501).json({
      error: 'Live LLM triage not wired yet; set LLM_STUB=1 to test stub mode.',
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
