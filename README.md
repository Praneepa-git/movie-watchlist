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

The backend provides health checks, movie CRUD, search, filtering, sorting and
collection statistics. It has no database, authentication or external movie API.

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

## Dashboard and statistics (Tasks 05.1–05.6)

Start the backend on port **5000** and the frontend on **5174**, in separate terminals:

```powershell
npm --prefix server start
npm --prefix client run dev
```

The existing Vite proxy forwards relative `/api` requests to the backend. The
dashboard at `/` shows Total Movies, Watchlist, Watched Movies, Favorites, Average
Rating, completion progress, planned/watching counts and up to five recent movie
cards. Cards link to details and retain favorite controls. Summary links and
shortcuts open the existing collections, Add Movie and Statistics pages.

`/statistics` shows viewing status, genre and monthly activity charts using
Recharts, alongside watched hours/minutes, rating and completion metrics. Charts
resize to their containers, have tooltips/legends, and include full text counts
for screen readers and readers who cannot distinguish chart colors. Long genre
labels are shortened only on chart axes; full names appear below and in tooltips.
An empty collection provides an Add Movie action; unrated collections explicitly
say **No rated movies**. Both pages handle loading and API errors with retry.
The chart library loads on demand when Statistics needs it.

### Read-only statistics API

`GET /api/statistics` returns HTTP 200 with a raw object, without a data wrapper.
It reads the complete collection once through the shared storage service, ignores
search/filter query parameters, and never writes movie records. Example response
for a two-movie fixture (month keys advance with the current UTC month):

```json
{
  "totalMovies": 2,
  "plannedMovies": 1,
  "watchingMovies": 0,
  "watchedMovies": 1,
  "watchlistCount": 1,
  "favoriteMovies": 1,
  "ratedMovies": 2,
  "averageRating": 8.875,
  "completionPercentage": 50,
  "totalWatchedDuration": 125,
  "genreDistribution": [{ "genre": "drama", "count": 2 }],
  "statusDistribution": [
    { "status": "PLANNED", "count": 1 },
    { "status": "WATCHING", "count": 0 },
    { "status": "WATCHED", "count": 1 }
  ],
  "monthlyActivity": [
    { "month": "2026-07", "count": 0 },
    { "month": "2026-08", "count": 0 },
    { "month": "2026-09", "count": 0 },
    { "month": "2026-10", "count": 0 },
    { "month": "2026-11", "count": 0 },
    { "month": "2026-12", "count": 1 }
  ],
  "recentlyAddedMovies": [
    {
      "id": "fixture-watched", "title": "Watched fixture", "releaseYear": 2000,
      "genre": "Drama", "status": "WATCHED", "rating": 9.25, "duration": 125,
      "isFavorite": true, "addedDate": "2026-12-18T10:00:00Z",
      "watchedDate": "2026-12-18T12:00:00Z"
    },
    {
      "id": "fixture-planned", "title": "Planned fixture", "releaseYear": 2001,
      "genre": "DRAMA", "status": "PLANNED", "rating": 8.5,
      "addedDate": "2026-12-17T10:00:00Z"
    }
  ]
}
```

Calculation rules:

- `totalMovies` counts every stored entry. Status counts recognize exact
  `PLANNED`, `WATCHING`, `WATCHED` values; unknown legacy statuses are excluded
  from these counts. Watchlist is planned plus watching.
- Favorites require `isFavorite === true`, regardless of status. Ratings include
  finite numeric values from 1 through 10, including decimals, in **all** statuses;
  null, missing, out-of-range and nonnumeric values are excluded. Average is
  `null` with no eligible ratings. The API preserves precision; pages round the
  average to two decimal places.
- Completion is watched / total × 100, or zero when empty. Pages show one decimal
  place. Watched duration sums only finite positive numeric durations belonging
  to watched movies; missing/invalid durations contribute nothing. The API returns
  minutes including decimals; the hours/minutes display rounds the sum once to
  the nearest minute.
- Each movie's genre string is trimmed and lowercased for a stable label. Equivalent
  names merge; groups sort lexically. Blank/missing/non-string genres use
  `unspecified`. The single genre field is treated as one genre, not split on commas.
- Monthly activity counts only watched movies with valid explicit watched dates,
  in UTC calendar months. Exactly six months are returned, oldest first, including
  the current month and zero months across year boundaries. Missing dates are
  never inferred from added dates or status. Invalid calendar dates and timestamps
  without a timezone are excluded using the existing date validation rules.
- Recent movies are full stored objects, ordered by valid added date descending,
  then lowercase title, exact title and ID ascending. Missing/invalid dates are
  last. At most five are returned; aggregation never mutates storage ordering.
- Empty arrays return zero counts, `null` average, empty genres/recent movies, three
  zero status entries and six zero activity months. Storage errors retain HTTP 500
  with `{"success":false,"message":"Internal server error"}`.

The existing MoviesProvider owns one statistics cache shared by both pages, with
no duplicate collection fetch for dashboard cards. Successful creation, editing,
deletion, favorite and status updates abort any pending statistics read and
invalidate the cache. A mounted consumer reloads immediately; otherwise the next
visit loads fresh data. Request identity and cancellation checks prevent late
responses from replacing newer data. Failed mutations leave the snapshot intact.
All Movies filters have a separate result set and never affect these statistics.
There is no polling for changes made outside this frontend session; reload the
page to see external edits or to advance an idle page into a new calendar month.

### Statistics testing and Postman

Run from the repository root:

```powershell
npm --prefix server test
npm --prefix client run build
node --test client/test/*.test.js
npm --prefix client run lint
git diff --check
Get-FileHash server/data/movies.json -Algorithm SHA256
```

Frontend tests use Node's existing test runner, Vite for JSX rendering, and the
existing browser helper. Browser tests require the production build and an
installed Edge/Chrome/Chromium; `MOVIE_WATCHLIST_BROWSER` can specify an executable.
They explicitly skip if none is available. Backend tests use isolated temporary
data files; browser tests serve only in-memory fixtures and never proxy to the
live backend. Tests cover calculations, calendar boundaries, recent ordering,
API/storage errors, rendering, retry, cache sharing, failed/successful mutations,
late responses, filter independence and chart sizing at 1280, 375 and 320 pixels.

In Postman, run only **Dashboard and Statistics (read-only)** in its saved order.
Its four GET requests capture the complete collection as a fixture, assert all
statistics against that fixture, verify filter independence, then confirm the
collection is unchanged and remove the temporary fixture variable. Avoid concurrent
edits during these snapshot assertions. No fixed totals or writable setup requests
are needed. Its assertion scripts also run against isolated fixtures in the backend
test suite; an interactive Postman run is optional.
