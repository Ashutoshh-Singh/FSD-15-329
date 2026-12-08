# Experiment 5 — Node.js `GET`, `POST`, `PUT`, `DELETE` Routes

Pure Node.js (`http`) REST API demonstrating method- and path-based routing for `GET`, `POST`, `PUT`, and `DELETE`, JSON body parsing, route parameters, and HTTP status codes (`200`, `201`, `400`, `404`, `405`).

## Files

- `server.js`: HTTP server and table-driven router (`GET /`, `GET /items`, `GET /items/:id`, `POST /items`, `PUT /items/:id`, `DELETE /items/:id`).
- `test.js`: Integration tests using `node:test`.

## Usage

```powershell
cd Experiment-5

# Start server (http://127.0.0.1:5000)
npm start

# Run tests
npm test
```
