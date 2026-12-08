# Experiment 3 — Basic Node.js HTTP Server

Basic HTTP server built with Node's built-in `http.createServer()` that returns `"Hello World"` along with explicit HTTP status codes and response headers.

## Files

- `server.js`: Creates and starts the HTTP server (`GET /` returns `200` + `"Hello World"` + headers; `GET /inspect` returns JSON showing status code and headers; unsupported routes return `404` or `405`).
- `test.js`: Automated HTTP integration tests using `node:test`.

## Usage

```powershell
cd Experiment-3

# Start the server (defaults to http://127.0.0.1:3000)
npm start

# Run tests
npm test
```
