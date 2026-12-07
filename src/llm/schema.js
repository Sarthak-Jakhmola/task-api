const { z } = require('zod');

const CATEGORIES = ['billing', 'bug', 'feature', 'other'];
const URGENCIES = ['low', 'normal', 'high'];

const triageInputSchema = z.object({
  text: z
    .string({
      required_error: 'Field "text" is required',
      invalid_type_error: 'Field "text" must be a string',
    })
    .trim()
    .min(1, 'Field "text" must not be empty')
    .max(2000, 'Field "text" must be 2000 characters or fewer'),
});

const triageOutputSchema = z
  .object({
    category: z.enum(CATEGORIES),
    urgency: z.enum(URGENCIES),
    confidence: z.number().min(0).max(1),
    reason: z.string().trim().min(1).max(300),
  })
  .strict();

const STUB_TRIAGE_OUTPUT = {
  category: 'bug',
  urgency: 'normal',
  confidence: 0.85,
  reason: 'Stub response: message mentions an application issue.',
};

module.exports = {
  CATEGORIES,
  URGENCIES,
  triageInputSchema,
  triageOutputSchema,
  STUB_TRIAGE_OUTPUT,
};
