# Task API

A lightweight SQLite-backed CRUD API for managing a to-do list, built with Node.js, Express, `better-sqlite3`, and Swagger UI for the **FlyRank Internship · Backend Track · Week 2 (A1) & Week 3 (A2)**.

Tasks are persisted on disk in a local SQLite database (`tasks.db`), so data survives server restarts. On first startup, `db.js` creates `tasks.db` and the `tasks` table automatically and seeds 3 initial tasks only when the table is empty.

## Run Locally

Requires Node.js 18+ (tested on Node.js v22.20.0).

```bash
npm install && npm start
```

The server starts on `http://localhost:3000`:
- API root: `http://localhost:3000/`
- Health check: `http://localhost:3000/health`
- Interactive Swagger UI: `http://localhost:3000/docs`

## Endpoints

| Method | Path | Description | Status Codes |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | Returns API name, version, and base endpoints | `200` |
| `GET` | `/health` | Health check returning `{"status":"ok"}` | `200` |
| `GET` | `/tasks` | Lists all tasks stored in SQLite | `200` |
| `GET` | `/tasks/:id` | Returns a single task by numeric ID | `200`, `404` |
| `POST` | `/tasks` | Creates a new task (`title` required, `done` defaults to `false`) | `201`, `400` |
| `PUT` | `/tasks/:id` | Updates a task's `title` and/or `done` flag | `200`, `400`, `404` |
| `DELETE` | `/tasks/:id` | Deletes a task by ID with an empty response body | `204`, `404` |
| `GET` | `/docs` | Serves interactive Swagger UI from `openapi.json` | `200` |

## Example `curl -i` Session

Create a task:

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

Update, validate, and delete:

```bash
# Update task 4
curl -i -X PUT http://localhost:3000/tasks/4 \
  -H "Content-Type: application/json" \
  -d '{"title":"Buy oat milk","done":true}'

# Missing title returns 400 Bad Request
curl -i -X POST http://localhost:3000/tasks \
  -H "Content-Type: application/json" \
  -d '{}'

# Unknown ID returns 404 Not Found
curl -i http://localhost:3000/tasks/99

# Delete task 4 (204 No Content)
curl -i -X DELETE http://localhost:3000/tasks/4
```

## Swagger UI

Interactive OpenAPI 3.0.3 documentation (defined in [openapi.json](./openapi.json)) is served at `http://localhost:3000/docs`.

![Task API Swagger UI](docs/swagger-ui.png)

## Database (SQLite)

- **Why SQLite:** SQLite runs in-process from a single local file (`tasks.db`) with zero external database server setup, supports parameterized SQL queries via `better-sqlite3`, and persists tasks across server restarts.
- **Database location:** `./tasks.db` in the repository root, initialized automatically by [db.js](./db.js) when the server starts. `tasks.db` is listed in `.gitignore` so every fresh clone starts cleanly with the 3 seeded tasks.

### Direct SQL Query Example

```sql
DELETE FROM tasks WHERE done = 1;
```

Running `UPDATE tasks SET done = 1;` followed by `DELETE FROM tasks WHERE done = 1;` directly against `tasks.db` removed all 3 completed tasks (`changes: 3`), and calling `GET /tasks` immediately returned `[]` with no server restart—confirming the API and DB Browser read from the same `tasks.db` file.

![DB Browser for SQLite](docs/db-browser.png)
