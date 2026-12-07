# Task & Auth API

An authenticated Express API with **Supabase Auth** (sign up, log in, log out, JWT verification middleware, public & protected routes) and **PostgreSQL CRUD** (`tasks`), packaged with Swagger UI Bearer Auth and Docker Compose for the **FlyRank Internship · Backend Track (Assignments A1–A4)**.

## Quick Start

### 1. Configure Environment Variables

Copy [.env.example](./.env.example) to `.env` (`.env` is git-ignored so secrets never enter Git):

```bash
cp .env.example .env
```

Set your Supabase project values from **Supabase Dashboard → Project Settings → API** (use the public `anon` key, never the `service_role` key; turn off **Confirm email** under **Authentication → Sign In / Providers → Email** for local testing):

| Variable | Purpose | Example |
| :--- | :--- | :--- |
| `PORT` | Port the Express server listens on | `3000` |
| `SUPABASE_URL` | Supabase Project URL | `https://your-project-ref.supabase.co` |
| `SUPABASE_KEY` | Supabase `anon` public API key | `your-anon-key` |
| `DATABASE_URL` | PostgreSQL connection string for local runs | `postgres://postgres:dev@localhost:5432/tasks` |
| `POSTGRES_USER` | PostgreSQL user (Docker Compose) | `postgres` |
| `POSTGRES_PASSWORD` | PostgreSQL password (Docker Compose) | `dev` |
| `POSTGRES_DB` | PostgreSQL database name (Docker Compose) | `tasks` |

### 2. Run the Server

Run the API locally (for A4 auth & public/protected routes):

```bash
npm install && npm start
```

Or run the full API + PostgreSQL stack with Docker Compose:

```bash
docker compose up
```

Access points:
- Swagger UI (with Bearer Auth padlock): `http://localhost:3000/docs`
- Health check: `http://localhost:3000/health`

## API Reference

### Authentication & Access-Control Endpoints (A4)

| Method | Path | Purpose | Auth Required | Status Codes |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/auth/signup` | Create a new user account via Supabase Auth | No | `201`, `400` |
| `POST` | `/auth/login` | Authenticate credentials and return JWT (`access_token`) | No | `200`, `400`, `401` |
| `POST` | `/auth/logout` | End the current session via Supabase Auth | `Bearer <token>` | `204`, `401` |
| `GET` | `/public/info` | Open public endpoint | No | `200` |
| `GET` | `/protected/profile` | Returns verified user metadata (`id`, `email`, `created_at`) | `Bearer <token>` | `200`, `401` |
| `GET` | `/protected/dashboard` | Second protected route guarded by `requireAuth` middleware | `Bearer <token>` | `200`, `401` |

### Task CRUD & System Endpoints (A1–A3)

| Method | Path | Purpose | Auth Required | Status Codes |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/` | API metadata | No | `200` |
| `GET` | `/health` | Health check (`{"status":"ok"}`) | No | `200` |
| `GET` | `/tasks` | List all tasks from PostgreSQL | No | `200` |
| `GET` | `/tasks/:id` | Get a single task by ID | No | `200`, `404` |
| `POST` | `/tasks` | Create a new task | No | `201`, `400` |
| `PUT` | `/tasks/:id` | Update a task's `title` and/or `done` | No | `200`, `400`, `404` |
| `DELETE` | `/tasks/:id` | Delete a task | No | `204`, `404` |
| `GET` | `/docs` | Interactive Swagger UI | No | `200` |

## Example `curl -i` Auth Flow

```bash
# 1. Public route (200)
curl -i http://localhost:3000/public/info

# 2. Protected route without token (401)
curl -i http://localhost:3000/protected/profile

# 3. Sign up (201)
curl -i -X POST http://localhost:3000/auth/signup \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"password123"}'

# 4. Log in to receive access_token (200)
curl -i -X POST http://localhost:3000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"password123"}'

# 5. Access protected route with Bearer JWT (200)
curl -i http://localhost:3000/protected/profile \
  -H "Authorization: Bearer <YOUR_ACCESS_TOKEN>"

# 6. Log out (204)
curl -i -X POST http://localhost:3000/auth/logout \
  -H "Authorization: Bearer <YOUR_ACCESS_TOKEN>"
```

## Screenshots

### Swagger UI with Bearer JWT Auth

![Swagger UI Bearer Auth](docs/auth-swagger.png)

### Task API Swagger UI & PostgreSQL

![Task API Swagger UI](docs/swagger-ui.png)

![PostgreSQL psql verification](docs/postgres-psql.png)
