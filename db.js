const { Pool } = require('pg');

let pool = null;

function getPool() {
  if (!pool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error('DATABASE_URL environment variable is required for task storage.');
    }
    pool = new Pool({ connectionString });
  }
  return pool;
}

const SEED_TASKS = [
  { title: 'Set up Node and Express server', done: true },
  { title: 'Build CRUD endpoints for tasks', done: false },
  { title: 'Test API in Swagger UI', done: false },
];

async function initDb(retries = 10, delayMs = 2000) {
  const db = getPool();
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      await db.query(`
        CREATE TABLE IF NOT EXISTS tasks (
          id SERIAL PRIMARY KEY,
          title TEXT NOT NULL,
          done BOOLEAN NOT NULL DEFAULT false
        )
      `);

      const { rows } = await db.query('SELECT COUNT(*)::int AS count FROM tasks');
      if (rows[0].count === 0) {
        const client = await db.connect();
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

async function getAllTasks() {
  const { rows } = await getPool().query('SELECT id, title, done FROM tasks ORDER BY id');
  return rows;
}

async function getTaskById(id) {
  const { rows } = await getPool().query('SELECT id, title, done FROM tasks WHERE id = $1', [id]);
  return rows[0] || null;
}

async function createTask(title) {
  const { rows } = await getPool().query(
    'INSERT INTO tasks (title, done) VALUES ($1, $2) RETURNING id, title, done',
    [title, false]
  );
  return rows[0];
}

async function updateTask(id, title, done) {
  const { rows } = await getPool().query(
    'UPDATE tasks SET title = $1, done = $2 WHERE id = $3 RETURNING id, title, done',
    [title, done, id]
  );
  return rows[0] || null;
}

async function deleteTask(id) {
  const result = await getPool().query('DELETE FROM tasks WHERE id = $1', [id]);
  return result.rowCount > 0;
}

module.exports = { getPool, initDb, getAllTasks, getTaskById, createTask, updateTask, deleteTask };
