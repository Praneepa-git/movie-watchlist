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

The backend provides health checks, movie CRUD, search, filtering, and sorting.
It has no database, authentication, external movie API, or statistics endpoint.

## Movie validation and safe storage (Task 02.1)

`server/src/utils/movieValidation.js` exports `createMovie(input)` to validate and
build a movie, and `validateMovieUpdate(input)` to validate a partial update.
Neither function writes data. Validation errors use HTTP 400 and the existing
`{"success":false,"message":"..."}` response format when passed to the error middleware.

- Creation requires `title`, `releaseYear`, and `genre`. Title and genre are trimmed,
  non-empty strings. Release year must be an integer from 1888 through the current
  year plus five; numeric strings are rejected.
- IDs use `crypto.randomUUID()`, and `addedDate` is generated as an ISO timestamp.
  Both fields are server-owned and rejected in creation and update input.
- `status` defaults to `PLANNED`; valid values are `PLANNED`, `WATCHING`, and `WATCHED`.
  `isFavorite` defaults to `false` and accepts only booleans.
- `duration` defaults to `null`; when supplied it accepts `null` or a finite,
  positive number of minutes. `rating` defaults to `null` and accepts `null` or a
  finite number from 1 through 10, including decimals.
- `director`, `posterUrl`, `description`, and `review` default to empty strings.
  Supplied values must be strings, are trimmed, and may be empty. Null is rejected.
  Poster URLs are stored as strings; URL syntax is not checked in this task.
- `watchedDate` defaults to `null`. It accepts `null`, a valid `YYYY-MM-DD` date,
  or an ISO timestamp with seconds and a timezone, with up to three fractional
  second digits. Dates are normalized to UTC ISO timestamps. Invalid calendar
  dates are rejected. Changing status does not automatically change watched date.
- Updates validate only supplied fields and never fill in defaults. Omitting a
  field preserves its stored value; explicitly setting nullable fields to `null`
  clears them. Required fields cannot become blank or null. Empty update objects,
  unsupported fields, incorrect types, and invalid values are rejected.

`movieStorage.js` exports `readMovies()` and `mutateMovies(callback)`. The callback
receives the latest movie array and must return the updated array, synchronously
or asynchronously. Validate client inputs before merging them into this array.
The callback must not call storage methods, because it already holds the queue.

```javascript
const movie = createMovie(input);
await mutateMovies(movies => [...movies, movie]);
```

The shared storage instance serializes reads and the entire read-modify-write
operation within one Node.js process. Overlapping reads share initialization.
Mutations write to a unique temporary file in the data directory and rename it
over `movies.json` only after writing finishes. Failed writes leave the saved file
intact; temporary files are removed on failure, and cleanup failures are reported.
Rejected operations release the queue so later requests can retry. Corrupted or
non-array JSON is never silently replaced. Separate server processes or independent
storage instances must not write to the same file concurrently.

## Automated backend tests

From the repository root:

```powershell
npm --prefix server test
```

The tests use Node's built-in test runner, temporary directories, and filesystem
mocks. They do not write to `server/data/movies.json`. CRUD integration tests run
isolated copies of the backend, including their own data files, and stop their
HTTP servers and remove temporary directories after each test.

## Movie CRUD API (Task 02.2)

| Method | Endpoint | Success status | Response |
| --- | --- | --- | --- |
| GET | `/api/movies` | 200 | Movie array, or `[]` when empty |
| GET | `/api/movies/:id` | 200 | Individual movie object |
| POST | `/api/movies` | 201 | Created movie object; `Location` header points to its URL |
| PUT | `/api/movies/:id` | 200 | Updated movie object |
| DELETE | `/api/movies/:id` | 200 | `{"success":true,"message":"Movie deleted successfully"}` |

POST and PUT accept JSON request bodies with `Content-Type: application/json`.
GET, POST, and PUT movie responses use the model directly, without a success/data
wrapper. PUT is a partial update: omitted fields retain their saved values, and
nullable fields can be cleared with `null`. The validation rules above apply.
`id` and `addedDate` are generated by the server; supplying either field in POST
or PUT is rejected. Movie information, status, rating, review, favorite indicator,
and watched date can all be updated through PUT.

Example POST body:

```json
{
  "title": "Interstellar",
  "releaseYear": 2014,
  "genre": "Science fiction"
}
```

Example created movie response (ID and creation timestamp vary):

```json
{
  "id": "123e4567-e89b-42d3-a456-426614174000",
  "title": "Interstellar",
  "releaseYear": 2014,
  "genre": "Science fiction",
  "duration": null,
  "director": "",
  "posterUrl": "",
  "description": "",
  "status": "PLANNED",
  "rating": null,
  "review": "",
  "isFavorite": false,
  "addedDate": "2026-12-16T10:00:00.000Z",
  "watchedDate": null
}
```

With the backend running, this PowerShell example creates, retrieves, updates,
and deletes a movie in that backend's data file:

```powershell
$baseUrl = 'http://localhost:5000/api/movies'
$createBody = @{
  title = 'Interstellar'
  releaseYear = 2014
  genre = 'Science fiction'
} | ConvertTo-Json
$movie = Invoke-RestMethod -Uri $baseUrl -Method Post -ContentType 'application/json' -Body $createBody

Invoke-RestMethod -Uri $baseUrl -Method Get
Invoke-RestMethod -Uri "$baseUrl/$($movie.id)" -Method Get

$updateBody = @{
  status = 'WATCHED'
  rating = 9
  review = 'Recommended'
  isFavorite = $true
  watchedDate = '2024-06-01'
} | ConvertTo-Json
Invoke-RestMethod -Uri "$baseUrl/$($movie.id)" -Method Put -ContentType 'application/json' -Body $updateBody
Invoke-RestMethod -Uri "$baseUrl/$($movie.id)" -Method Delete
```

Errors retain the centralized `{"success":false,"message":"..."}` format:

- HTTP 400: invalid input, such as `{"success":false,"message":"title must not be blank."}`.
- HTTP 404: nonexistent movie IDs return `{"success":false,"message":"Movie not found"}`.
  Unknown API endpoints retain the existing `Endpoint not found` message.
- HTTP 500: unexpected storage/server errors return
  `{"success":false,"message":"Internal server error"}`; diagnostic details stay in server logs.

Every mutation uses the shared serialized storage operation. Updates look up the
latest movie, validate input, and merge fields inside the queue. Deletions check
existence and remove the movie inside the same operation. Success is returned
only after the atomic file replacement completes. Concurrent updates to different
fields preserve each other; for conflicting changes to the same field, the last
operation in the queue wins. A mutation targeting an already deleted movie
returns 404 and cannot recreate it.

## Movie search, filters and sorting (Tasks 04.1–04.6)

`GET /api/movies` accepts the optional query parameters below. Responses remain
raw movie arrays; multiple filters use **AND** logic. An omitted query preserves
the stored array order. Results never reorder or rewrite the JSON storage file.

| Parameter | Meaning |
| --- | --- |
| `search` | Trimmed, case-insensitive partial title match; blank search is ignored |
| `genre` | Trimmed, case-insensitive exact genre match |
| `releaseYear` | Integer from 1888 through the current server year + 5 |
| `status` | `PLANNED`, `WATCHING`, or `WATCHED` |
| `minRating` | Decimal number from 1–10; excludes unrated movies |
| `sort` | One of the values below; omitted means stored/default order |

Sort values: `added_desc` (recently added), `added_asc` (oldest added),
`title_asc`, `title_desc`, `year_desc`, `year_asc`, `rating_desc`, `rating_asc`.
Unrated movies stay last in both rating orders. Missing/invalid added dates stay
last in both added-date orders. Ties use case-insensitive title, exact title,
then ID ascending, independently of the primary sort direction. Text comparisons
use locale-independent lexical ordering. Sorting works on a new array.

Unknown/repeated parameters, blank values other than `search`, invalid numeric
ranges, invalid statuses and unsupported sorts return HTTP 400 using the existing
`{"success":false,"message":"..."}` envelope. Years use decimal integer digits;
minimum ratings use decimal notation. No matches return `[]`, not 404.

Read-only examples:

```powershell
curl.exe "http://localhost:5000/api/movies?search=INTER&sort=title_asc"
curl.exe "http://localhost:5000/api/movies?genre=Science%20fiction&releaseYear=2014&status=WATCHED&minRating=8.5&sort=rating_desc"
```

All Movies uses the backend for active queries and debounces title typing by
300 ms. Genre/year choices come from the complete shared collection; query
results are separate from that cache. Clear filters restores the default order.
Watchlist, Watched history and Favorites retain their existing membership rules.
Confirmed mutations invalidate active queries. Filter controls reset when leaving
All Movies; they are not persisted in the URL or local storage. The minimum-rating
dropdown offers whole-number thresholds; the API also accepts decimal thresholds.

## Run the Postman collection locally

1. From the repository root, start the backend with `npm --prefix server start`.
2. In Postman, use **Import** to import both files from `postman/`:
   `Movie Watchlist API.postman_collection.json` and
   `Movie Watchlist - Local.postman_environment.json`.
3. Select the **Movie Watchlist - Local** environment. Its exported values are
   `baseUrl = http://localhost:5000` and an empty `movieId`. If using another local
   port, change `baseUrl` in the selected environment.
4. Run the original eight requests in their saved order, either manually or with the
   Collection Runner: Health Check, Get All Movies, Create Movie, Get Movie by ID,
   Update Movie, Delete Movie, Create Movie - Invalid Input, Get Movie - Not Found.
5. Review Postman's test results. Expected statuses in that order are
   **200, 200, 201, 200, 200, 200, 400, 404**.

Create Movie automatically saves the response's top-level `id` to the selected
environment's `movieId` only after HTTP 201 with valid JSON containing a UUID v4
ID. Invalid responses fail an assertion without replacing the current value.
Delete Movie keeps `movieId` so the final request can verify that the deleted
movie returns 404. After that check, clear `movieId` before re-exporting the
environment for Git; keep credentials and account-specific metadata out of exports.

This collection changes local development data in `server/data/movies.json`.
A complete successful run deletes the movie it created; interrupted or failed
runs can leave a test record behind. Stop the backend with Ctrl+C when finished.

The **Search, Filtering and Sorting (read-only)** folder contains only GET requests,
including combined filters, all eight sorts and invalid-query assertions. Run
that folder alone to verify queries without creating, updating or deleting records.
