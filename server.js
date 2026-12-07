require('dotenv').config();
const express = require('express');
const swaggerUi = require('swagger-ui-express');
const openapiSpec = require('./openapi.json');
const { initDb, getAllTasks, getTaskById } = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

app.use('/docs', swaggerUi.serve, swaggerUi.setup(openapiSpec));

app.use(express.json());
app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({ error: 'Invalid JSON request body' });
  }
  return next(err);
});

function validateTitle(title) {
  if (typeof title !== 'string' || title.trim().length === 0) {
    return 'Field "title" is required and must be a non-empty string';
  }
  return null;
}

function parsePositiveIntId(idParam) {
  const id = Number(idParam);
  if (!Number.isInteger(id) || id <= 0) {
    return null;
  }
  return id;
}

app.get('/', (req, res) => {
  res.json({
    name: 'Task API',
    version: '1.0',
    endpoints: ['/tasks'],
  });
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.get('/tasks', async (req, res, next) => {
  try {
    const tasks = await getAllTasks();
    res.json(tasks);
  } catch (err) {
    next(err);
  }
});

app.get('/tasks/:id', async (req, res, next) => {
  try {
    const id = parsePositiveIntId(req.params.id);
    if (!id) {
      return res.status(404).json({ error: `Task ${req.params.id} not found` });
    }
    const task = await getTaskById(id);
    if (!task) {
      return res.status(404).json({ error: `Task ${req.params.id} not found` });
    }
    return res.json(task);
  } catch (err) {
    return next(err);
  }
});

app.post('/tasks', (req, res) => {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const titleError = validateTitle(body.title);
  if (titleError) {
    return res.status(400).json({ error: titleError });
  }

  const trimmedTitle = body.title.trim();
  const info = db.prepare('INSERT INTO tasks (title, done) VALUES (?, ?)').run(trimmedTitle, 0);
  const createdTask = db
    .prepare('SELECT id, title, done FROM tasks WHERE id = ?')
    .get(info.lastInsertRowid);

  return res.status(201).json(formatTask(createdTask));
});

app.put('/tasks/:id', (req, res) => {
  const task = findTaskByParam(req.params.id);
  if (!task) {
    return res.status(404).json({ error: `Task ${req.params.id} not found` });
  }

  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const hasTitle = Object.prototype.hasOwnProperty.call(body, 'title');
  const hasDone = Object.prototype.hasOwnProperty.call(body, 'done');

  if (!hasTitle && !hasDone) {
    return res.status(400).json({ error: 'Provide at least "title" or "done" to update' });
  }

  if (hasTitle) {
    const titleError = validateTitle(body.title);
    if (titleError) {
      return res.status(400).json({ error: titleError });
    }
  }

  if (hasDone && typeof body.done !== 'boolean') {
    return res.status(400).json({ error: 'Field "done" must be a boolean' });
  }

  const updatedTitle = hasTitle ? body.title.trim() : task.title;
  const updatedDone = hasDone ? body.done : task.done;

  db.prepare('UPDATE tasks SET title = ?, done = ? WHERE id = ?').run(
    updatedTitle,
    updatedDone ? 1 : 0,
    task.id
  );

  const updatedTask = db
    .prepare('SELECT id, title, done FROM tasks WHERE id = ?')
    .get(task.id);

  return res.json(formatTask(updatedTask));
});

app.delete('/tasks/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(404).json({ error: `Task ${req.params.id} not found` });
  }

  const info = db.prepare('DELETE FROM tasks WHERE id = ?').run(id);
  if (info.changes === 0) {
    return res.status(404).json({ error: `Task ${req.params.id} not found` });
  }

  return res.status(204).send();
});

initDb()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Server running at http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Failed to initialize database:', err);
    process.exit(1);
  });
