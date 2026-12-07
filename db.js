const path = require('path');
const Database = require('better-sqlite3');

const dbPath = path.join(__dirname, 'tasks.db');
const db = new Database(dbPath);

db.exec(`
  CREATE TABLE IF NOT EXISTS tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    done INTEGER NOT NULL DEFAULT 0
  )
`);

const { count } = db.prepare('SELECT COUNT(*) AS count FROM tasks').get();

if (count === 0) {
  const insertSeed = db.prepare('INSERT INTO tasks (title, done) VALUES (?, ?)');
  const seedMany = db.transaction((items) => {
    for (const item of items) {
      insertSeed.run(item.title, item.done ? 1 : 0);
    }
  });

  seedMany([
    { title: 'Set up Node and Express server', done: true },
    { title: 'Build CRUD endpoints for tasks', done: false },
    { title: 'Test API in Swagger UI', done: false },
  ]);
}

module.exports = db;
