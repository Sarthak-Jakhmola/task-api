require('dotenv').config();
const express = require('express');
const swaggerUi = require('swagger-ui-express');
const openapiSpec = require('./openapi.json');
const {
  initDb,
  getAllTasks,
  getTaskById,
  createTask,
  updateTask,
  deleteTask,
} = require('./db');
const { supabase, getSupabaseClient } = require('./supabase');
const requireAuth = require('./middleware/auth');
const triageRouter = require('./src/routes/triage');

const app = express();
const PORT = process.env.PORT || 3000;

app.use('/docs', swaggerUi.serve, swaggerUi.setup(openapiSpec));

app.use(express.json());
app.use(triageRouter);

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

function validateCredentials(body) {
  const email = body && typeof body.email === 'string' ? body.email.trim() : '';
  const password = body && typeof body.password === 'string' ? body.password : '';
  if (!email || !password) {
    return { error: 'Fields "email" and "password" are required' };
  }
  return { email, password };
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

app.post('/auth/signup', async (req, res, next) => {
  try {
    const creds = validateCredentials(req.body);
    if (creds.error) {
      return res.status(400).json({ error: creds.error });
    }

    const { data, error } = await getSupabaseClient().auth.signUp({
      email: creds.email,
      password: creds.password,
    });

    if (error) {
      return res.status(400).json({ error: error.message });
    }

    return res.status(201).json({ user: data.user });
  } catch (err) {
    return next(err);
  }
});

app.post('/auth/login', async (req, res, next) => {
  try {
    const creds = validateCredentials(req.body);
    if (creds.error) {
      return res.status(400).json({ error: creds.error });
    }

    const { data, error } = await getSupabaseClient().auth.signInWithPassword({
      email: creds.email,
      password: creds.password,
    });

    if (error || !data.session) {
      return res.status(401).json({ error: 'Invalid login credentials' });
    }

    return res.status(200).json({
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
      token_type: data.session.token_type,
      expires_in: data.session.expires_in,
      user: data.user,
    });
  } catch (err) {
    return next(err);
  }
});

app.post('/auth/logout', requireAuth, async (req, res, next) => {
  try {
    const { error } = await getSupabaseClient().auth.signOut();
    if (error) {
      return res.status(400).json({ error: error.message });
    }
    return res.status(204).send();
  } catch (err) {
    return next(err);
  }
});

app.get('/public/info', (req, res) => {
  res.json({ message: 'Welcome stranger! This info is public.' });
});

app.get('/protected/profile', requireAuth, (req, res) => {
  return res.json({
    id: req.user.id,
    email: req.user.email,
    created_at: req.user.created_at,
  });
});

app.get('/protected/dashboard', requireAuth, (req, res) => {
  return res.json({
    message: 'Welcome to your protected dashboard',
    user: {
      id: req.user.id,
      email: req.user.email,
    },
  });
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

app.post('/tasks', async (req, res, next) => {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const titleError = validateTitle(body.title);
    if (titleError) {
      return res.status(400).json({ error: titleError });
    }

    const createdTask = await createTask(body.title.trim());
    return res.status(201).json(createdTask);
  } catch (err) {
    return next(err);
  }
});

app.put('/tasks/:id', async (req, res, next) => {
  try {
    const id = parsePositiveIntId(req.params.id);
    if (!id) {
      return res.status(404).json({ error: `Task ${req.params.id} not found` });
    }

    const existing = await getTaskById(id);
    if (!existing) {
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

    const updatedTitle = hasTitle ? body.title.trim() : existing.title;
    const updatedDone = hasDone ? body.done : existing.done;

    const updatedTask = await updateTask(id, updatedTitle, updatedDone);
    return res.json(updatedTask);
  } catch (err) {
    return next(err);
  }
});

app.delete('/tasks/:id', async (req, res, next) => {
  try {
    const id = parsePositiveIntId(req.params.id);
    if (!id) {
      return res.status(404).json({ error: `Task ${req.params.id} not found` });
    }

    const deleted = await deleteTask(id);
    if (!deleted) {
      return res.status(404).json({ error: `Task ${req.params.id} not found` });
    }

    return res.status(204).send();
  } catch (err) {
    return next(err);
  }
});

app.use(triageRouter);

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

async function startServer() {
  if (process.env.DATABASE_URL) {
    try {
      await initDb(3, 1000);
      console.log('Connected to PostgreSQL');
    } catch (err) {
      console.warn('PostgreSQL unavailable at startup (task routes will retry/fail until DB is up):', err.message);
    }
  }

  if (supabase) {
    console.log('Supabase client initialized');
  } else {
    console.warn('SUPABASE_URL / SUPABASE_KEY not set — auth routes require Supabase configuration');
  }

  app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT} and connected to Supabase`);
  });
}

startServer();
