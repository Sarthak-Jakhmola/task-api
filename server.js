const express = require('express');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({ error: 'Invalid JSON request body' });
  }
  return next(err);
});

const tasks = [
  { id: 1, title: 'Set up Node and Express server', done: true },
  { id: 2, title: 'Build CRUD endpoints for tasks', done: false },
  { id: 3, title: 'Test API in Swagger UI', done: false },
];
let nextId = 4;

function validateTitle(title) {
  if (typeof title !== 'string' || title.trim().length === 0) {
    return 'Field "title" is required and must be a non-empty string';
  }
  return null;
}

function findTaskByParam(idParam) {
  const id = Number(idParam);
  if (!Number.isInteger(id) || id <= 0) {
    return null;
  }
  return tasks.find((task) => task.id === id) || null;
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

app.get('/tasks', (req, res) => {
  res.json(tasks);
});

app.get('/tasks/:id', (req, res) => {
  const task = findTaskByParam(req.params.id);
  if (!task) {
    return res.status(404).json({ error: `Task ${req.params.id} not found` });
  }
  return res.json(task);
});

app.post('/tasks', (req, res) => {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const titleError = validateTitle(body.title);
  if (titleError) {
    return res.status(400).json({ error: titleError });
  }

  const newTask = {
    id: nextId++,
    title: body.title.trim(),
    done: false,
  };
  tasks.push(newTask);
  return res.status(201).json(newTask);
});

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
