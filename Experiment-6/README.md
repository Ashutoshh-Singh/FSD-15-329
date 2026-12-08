# Experiment 6 — Express.js Server Serving HTML Files via `fs`

Simple Express.js server that reads separate HTML files from `pages/` using Node's `fs.readFile()` for each route.

## Files

- `server.js`: Express server mapping `/` -> `pages/index.html`, `/about` -> `pages/about.html`, `/contact` -> `pages/contact.html`, and fallback `404` -> `pages/404.html`.
- `pages/`: Separate HTML files (`index.html`, `about.html`, `contact.html`, `404.html`).
- `test.js`: Automated HTTP integration tests using `node:test`.

## Usage

```powershell
cd Experiment-6
npm install
npm start
```

Visit `http://127.0.0.1:3000/`, `http://127.0.0.1:3000/about`, or `http://127.0.0.1:3000/contact`.

Run tests:

```powershell
npm test
```
