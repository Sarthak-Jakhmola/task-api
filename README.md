# Task API

A containerized CRUD API for managing a to-do list, built with Node.js, Express, PostgreSQL (`pg`), Docker Compose, and Swagger UI for the **FlyRank Internship · Backend Track (Assignments A1–A3)**.

Storage progression in this repository:
1. **A1:** In-memory array
2. **A2:** Local SQLite file (`tasks.db`)
3. **A3:** Containerized PostgreSQL (`postgres:16-alpine`) with persistent Docker volume (`taskdata`)

## Run Everything in One Command

Requires [Docker Desktop](https://www.docker.com/products/docker-desktop/) (or Docker Engine + Compose).

```bash
cp .env.example .env && docker compose up
```

*(On Windows Command Prompt, use `copy .env.example .env && docker compose up`.)*

This starts:
- `db`: PostgreSQL 16 with persistent volume `taskdata` and health check
- `api`: Express Task API on `http://localhost:3000`, which automatically creates the `tasks` table and seeds 3 initial tasks on first run

Access points:
- API root: `http://localhost:3000/`
- Health check: `http://localhost:3000/health`
- Interactive Swagger UI: `http://localhost:3000/docs`

### Running API Locally Against Dockerized Postgres

If you prefer running `node server.js` outside a container against a standalone Postgres container:

```bash
docker run --name taskdb -e POSTGRES_PASSWORD=dev -e POSTGRES_DB=tasks -p 5432:5432 -v taskdata:/var/lib/postgresql/data -d postgres:16-alpine
cp .env.example .env
npm install && npm start
```

## Environment Variables

Secrets live in `.env` (git-ignored) rather than hardcoded in source files. Copy [.env.example](./.env.example) to `.env` before running:

| Variable | Purpose | Example |
| :--- | :--- | :--- |
| `DATABASE_URL` | PostgreSQL connection string used when running `node server.js` locally | `postgres://postgres:dev@localhost:5432/tasks` |
| `POSTGRES_USER` | PostgreSQL user for Compose `db` and `api` services | `postgres` |
| `POSTGRES_PASSWORD` | PostgreSQL password for Compose `db` and `api` services | `dev` |
| `POSTGRES_DB` | Database name for Compose `db` and `api` services | `tasks` |

## Endpoints

| Method | Path | Description | Status Codes |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | Returns API name, version, and base endpoints | `200` |
| `GET` | `/health` | Health check returning `{"status":"ok"}` | `200` |
| `GET` | `/tasks` | Lists all tasks from PostgreSQL | `200` |
| `GET` | `/tasks/:id` | Returns a single task by numeric ID | `200`, `404` |
| `POST` | `/tasks` | Creates a new task (`title` required, `done` defaults to `false`) | `201`, `400` |
| `PUT` | `/tasks/:id` | Updates a task's `title` and/or `done` flag | `200`, `400`, `404` |
| `DELETE` | `/tasks/:id` | Deletes a task by ID with an empty response body | `204`, `404` |
| `GET` | `/docs` | Serves interactive Swagger UI from `openapi.json` | `200` |

## Example `curl -i` Session

```bash
curl -i -X POST http://localhost:3000/tasks \
  -H "Content-Type: application/json" \
  -d '{"title":"Buy milk"}'
```

```http
HTTP/1.1 201 Created
X-Powered-By: Express
Content-Type: application/json; charset=utf-8
Content-Length: 40
ETag: W/"28-PpSBYV7i68cXyGc7AhjVpkZkY5Q"
Date: Mon, 07 Dec 2026 19:49:22 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"id":4,"title":"Buy milk","done":false}
```

## Database & Swagger Screenshots

PostgreSQL (`psql` `\dt` and `SELECT * FROM tasks;`):

![PostgreSQL psql verification](docs/postgres-psql.png)

Interactive Swagger UI ([openapi.json](./openapi.json) served at `/docs`):

![Task API Swagger UI](docs/swagger-ui.png)
