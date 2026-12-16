# movie-watchlist
Movie Watchlist and Review Management System - Individual Internship Project at Gamage Recruiters (PVT) LTD

## Backend setup (Task 01)

The backend uses JavaScript ES modules, Express, and a local JSON file. Use Node.js
22.17.1 (the project version). From the repository root:

```powershell
cd server
npm install
npm start
```

For development, run `npm run dev` instead. It uses Node's built-in watch mode;
no nodemon is required. Stop either command with Ctrl+C.

The default port is 5000. To choose another port in PowerShell:

```powershell
$env:PORT = '5001'
npm start
# After stopping the server, remove the override to use port 5000 again:
Remove-Item Env:PORT
```

`PORT` is read from the process environment; `.env` files are not loaded automatically.
You can also start the backend from the repository root with `npm --prefix server start`.

## Manual API checks

With the backend running, open another PowerShell terminal:

```powershell
curl.exe -i http://localhost:5000/api/health
curl.exe -i http://localhost:5000/api/movies
curl.exe -i http://localhost:5000/api/unknown
```

- `GET /api/health`: HTTP 200 with
  `{"success":true,"message":"Movie Watchlist API is running"}`.
- `GET /api/movies`: HTTP 200 with the stored movie array (initially `[]`).
- Unknown endpoints: HTTP 404 with
  `{"success":false,"message":"Endpoint not found"}`.

Use the selected port in these URLs if you set `PORT`.

## Movie storage and errors

`server/data/movies.json` stays in version control. Its location is resolved from
the storage module, independently of the terminal's current directory. A missing
directory or file is created automatically with an empty array. Existing files
are never replaced during initialization.

Startup checks that movie storage contains valid JSON and that its top-level value
is an array. If storage cannot be read or validated, startup logs the error and exits
with a failure status. If a storage error occurs after startup, the API returns a
JSON HTTP 500 response and logs details in the server terminal. Corrupted data is
left untouched; back it up and repair it manually before restarting. Malformed JSON
request bodies receive a JSON HTTP 400 response.

This foundation includes only health and movie-list reads. It has no database,
authentication, external movie API, write endpoints, or statistics.
