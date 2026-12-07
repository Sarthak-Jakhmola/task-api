const express = require('express');

const app = express();
const PORT = process.env.PORT || 3000;

const tasks = [
  { id: 1, title: 'Set up Node and Express server', done: true },
  { id: 2, title: 'Build CRUD endpoints for tasks', done: false },
  { id: 3, title: 'Test API in Swagger UI', done: false },
];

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

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
