require('dotenv').config();
const fs = require('fs');
const path = require('path');

const CASES_PATH = path.join(__dirname, 'cases.json');
const BASE_URL = process.env.EVAL_BASE_URL || `http://localhost:${process.env.PORT || 3000}`;

async function main() {
  const cases = JSON.parse(fs.readFileSync(CASES_PATH, 'utf8'));
  let passed = 0;
  const failures = [];

  for (const testCase of cases) {
    const res = await fetch(`${BASE_URL}/triage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: testCase.text }),
    });

    const data = await res.json();
    const ok = res.ok && data.category === testCase.expected.category;

    if (ok) {
      passed += 1;
      console.log(`PASS [${testCase.id} ${testCase.label}] -> category=${data.category}, urgency=${data.urgency}, confidence=${data.confidence}`);
    } else {
      failures.push({
        id: testCase.id,
        label: testCase.label,
        status: res.status,
        expected: testCase.expected.category,
        actual: data.category || data.error,
      });
      console.log(`FAIL [${testCase.id} ${testCase.label}] -> expected=${testCase.expected.category}, got=${data.category || JSON.stringify(data)}`);
    }
  }

  const pct = Math.round((passed / cases.length) * 100);
  console.log(`\nScore: ${passed}/${cases.length} (${pct}%)`);
  if (failures.length > 0) {
    console.log('Failed cases:', JSON.stringify(failures, null, 2));
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('Eval runner failed:', err.message);
  process.exit(1);
});
