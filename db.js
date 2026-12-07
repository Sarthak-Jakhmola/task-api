const { Pool } = require('pg');

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error('DATABASE_URL environment variable is required. Copy .env.example to .env.');
}

const pool = new Pool({ connectionString });

const SEED_TASKS = [
  { title: 'Set up Node and Express server', done: true },
  { title: 'Build CRUD endpoints for tasks', done: false },
  { title: 'Test API in Swagger UI', done: false },
];

async function initDb(retries = 10, delayMs = 2000) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS tasks (
          id SERIAL PRIMARY KEY,
          title TEXT NOT NULL,
          done BOOLEAN NOT NULL DEFAULT false
        )
      `);

      const { rows } = await pool.query('SELECT COUNT(*)::int AS count FROM tasks');
      if (rows[0].count === 0) {
        const client = await pool.connect();
        try {
          await client.query('BEGIN');
          for (const task of SEED_TASKS) {
            await client.query('INSERT INTO tasks (title, done) VALUES ($1, $2)', [
              task.title,
              task.done,
            ]);
          }
          await client.query('COMMIT');
        } catch (err) {
          await client.query('ROLLBACK');
          throw err;
        } finally {
          client.release();
        }
      }
      return;
    } catch (err) {
      if (attempt === retries) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}

module.exports = { pool, initDb };
