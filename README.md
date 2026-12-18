# Movie Watchlist & Review Management System

An individual internship project for **Gamage Recruiters (PVT) LTD**. This
single-user application helps a person manually organize movies, plan what to
watch, record viewing history, save ratings and reviews, and explore their
collection through statistics.

## Objectives and scope

- Keep personal movie information and viewing progress in one place.
- Make watchlists, favorites and watched history easy to browse and search.
- Provide useful summaries of ratings, genres, activity and watched time.
- Demonstrate a React frontend, a validated REST API and safe JSON persistence.

The application runs locally for one user. Authentication, accounts, multi-user
management, databases, external movie APIs, streaming, payments and subscriptions
are outside its scope. Movies and poster URLs are entered manually.

## Implemented features

- Create, view, edit and delete movies using a shared Add/Edit form.
- Track Planned, Watching and Watched statuses, optional completion dates,
  favorites, decimal ratings from 1 to 10, and editable personal reviews.
- Search titles; combine genre, year, status and minimum-rating filters; sort by
  date added, title, release year or rating.
- View dashboard totals, watchlist counts, average rating, completion progress
  and the latest five added movies with links to details.
- Explore status and genre distributions, six months of viewing activity, total
  watched time and readable text summaries alongside responsive charts.
- Handle loading, empty collections, failed requests, retry and missing records.
- Use compact poster grids, image fallbacks, keyboard focus, responsive navigation,
  accessible form errors and a native delete confirmation dialog.

The cinematic palette is primary `#E50914`, background `#101827`, surface
`#243044`, text `#F9FAFB`, and rating accent `#FACC15`.

## Technology and architecture

| Area | Technologies |
| --- | --- |
| Frontend | React, Vite, Tailwind CSS, React Router, Fetch |
| Visualization | Recharts and Lucide React |
| Backend | Node.js, Express, REST API, JavaScript ES modules |
| Persistence | Local JSON file, serialized operations and atomic replacement |
| Quality | Node test runner, Vite JSX rendering, headless browser tests, Oxlint |
| Development tools | Git, GitHub and Postman collection/environment files |

```text
Browser -> React frontend -> relative /api requests -> Express -> JSON file
```

Development uses Vite's proxy between ports 5174 and 5000. Production uses a
single Express process on port 5000 to serve both the API and `client/dist`.
Controllers validate requests and delegate persistence to the storage service;
statistics aggregate one complete snapshot in a separately testable utility.

MoviesProvider shares the complete collection, cached movie entities, mutation
locks and statistics. Search results are separate so filters never shrink
collection totals. Successful mutations invalidate statistics and active searches;
an active consumer refreshes immediately, otherwise the next visit loads fresh
data. Request identities and AbortController prevent old responses from replacing
newer data. Failed writes retain the confirmed cache and entered form values.
Title search is debounced by 300 ms; other controls refresh immediately.

## Movie management workflow

1. Open **Add Movie** and enter title, release year and genre. Other fields are optional.
2. Use **Watchlist** for Planned and Watching movies; use the status control to
   mark a movie Watched and confirm its completion date.
3. Open movie details to edit information, ratings, reviews, favorites or dates.
   The API treats status and dates independently; changing status does not invent
   a date or clear an existing one. The quick status UI asks for a date when first
   marking an undated movie Watched.
4. Browse Watched history and Favorites, or combine filters in All Movies.
5. Review dashboard/statistics updates. Confirm deletion only when intended;
   Cancel and Escape return focus to the original control.

## Folder structure

```text
client/
  public/              Local favicon and optional public assets
  src/
    components/        Shared movie, form, dialog, state and chart components
    context/           Shared collection/entity/statistics provider
    hooks/             Collection, filtered query, details and statistics hooks
    layouts/           Responsive application shell and navigation
    pages/             Routed pages
    services/          Relative Fetch API client and response validation
    utils/             Form, collection and display helpers
  test/                Unit, rendering and browser regression tests
  vite.config.js       Port 5174 and /api proxy to port 5000
server/
  src/
    controllers/       Movie CRUD and statistics handlers
    middleware/        JSON errors and production frontend serving
    routes/            Movie and statistics REST routes
    services/          Serialized JSON storage
    utils/             Validation, queries and statistics calculations
    app.js             Express application factory
    server.js          Storage checks and HTTP startup
    production.js      Portable production-mode entry
  data/movies.json     Existing local movie records; preserve this file
  test/                Isolated storage, API, production and Postman tests
postman/               API collection and local environment
```

Generated `dist`, `node_modules`, logs and local secret files are ignored by Git.

## Prerequisites and installation

Use **Node.js 22.17.1** and **npm 10.9.2** (the versions used for final testing),
PowerShell on Windows, and Git to obtain the project. Postman is optional for
interactive API checks. Browser tests need an installed Edge, Chrome or Chromium.

From the repository root:

```powershell
npm --prefix server ci
npm --prefix client ci
```

These commands install the versions in the existing lockfiles. They do not seed
or migrate movie records. Keep a backup of personal movie data before deliberately
editing or deleting records through the application.

## Development startup

Use two terminals at the repository root:

```powershell
# Terminal 1: backend at http://localhost:5000
npm --prefix server run dev

# Terminal 2: frontend at http://localhost:5174
npm --prefix client run dev
```

`npm --prefix server start` runs the API without watch mode. Vite reserves port
5174 with `strictPort`; stop an existing process if that port is occupied. Its
proxy preserves the `/api` prefix and targets `http://localhost:5000`.

## Local production build and startup

Stop the development backend if it is already using port 5000, then run:

```powershell
npm --prefix client run build
npm --prefix server run start:production
```

Open **http://localhost:5000**. A separate Vite server is unnecessary. The npm
entry sets production mode in JavaScript, so no Unix-only environment assignment
or new dependency is needed. Paths resolve from source modules, not the terminal's
working directory. Stop the server with Ctrl+C.

Express serves only `client/dist`. API routes and unknown `/api` paths are handled
before the SPA fallback, preserving JSON errors. Direct page navigation and
refreshes return `index.html`; missing assets return 404 instead of HTML. Local
JSON data, source code and dotfiles are not exposed as static files. Missing or
unreadable `index.html` prevents startup with an instruction to build the client.
Rebuild and restart after frontend changes. This configuration is for local
single-user demonstration and has no public-hosting security features.

The server reads `PORT` from the process environment; `.env` files are not loaded.
For an alternate production port in PowerShell:

```powershell
$env:PORT = '5001'
npm --prefix server run start:production
# After stopping the server:
Remove-Item Env:PORT
```

Relative API URLs continue to work on that port. Keep the development backend
on port 5000 unless the Vite proxy is also deliberately changed.

## Pages and routes

| Page | Route |
| --- | --- |
| Dashboard | `/` |
| All Movies | `/movies` |
| Watchlist | `/watchlist` |
| Watched history | `/watched` |
| Favorites | `/favorites` |
| Movie Details | `/movies/:id` |
| Add Movie | `/movies/new` |
| Edit Movie | `/movies/:id/edit` |
| Statistics | `/statistics` |

Unknown frontend paths show the application's Not Found page. Missing movie IDs
show a separate Movie not found state. Add and Edit reuse MovieForm.

## REST API

| Method | Endpoint | Success response |
| --- | --- | --- |
| GET | `/api/health` | 200: `{ "success": true, "message": "Movie Watchlist API is running" }` |
| GET | `/api/movies` | 200: raw movie array, including `[]` |
| GET | `/api/movies/:id` | 200: raw movie object |
| POST | `/api/movies` | 201: created movie; `Location` header identifies its URL |
| PUT | `/api/movies/:id` | 200: updated movie; accepts partial fields |
| DELETE | `/api/movies/:id` | 200: `{ "success": true, "message": "Movie deleted successfully" }` |
| GET | `/api/statistics` | 200: raw statistics object described below |

POST and PUT accept JSON with `Content-Type: application/json`. Movie/statistics
success responses have no `data` wrapper. Error responses are consistently
`{ "success": false, "message": "..." }`:

- **400:** invalid movie/query input; malformed JSON returns `Invalid JSON request body`.
- **404:** missing movie returns `Movie not found`; unknown endpoints return `Endpoint not found`.
- **500:** storage/server failures return `Internal server error`. Paths and stack
  traces stay in server logs; corrupt storage is never silently reset.

Read-only checks against local data:

```powershell
curl.exe http://localhost:5000/api/health
curl.exe http://localhost:5000/api/movies
curl.exe http://localhost:5000/api/statistics
curl.exe -i http://localhost:5000/api/unknown
```

### Search, combined filtering and sorting

`GET /api/movies` accepts the following optional query parameters. Filters combine
using **AND**, and no matches return `[]`. Omitted parameters preserve stored order.

| Parameter | Meaning |
| --- | --- |
| `search` | Trimmed, case-insensitive partial title; blank search is ignored |
| `genre` | Trimmed, case-insensitive exact genre |
| `releaseYear` | Integer from 1888 through current server year + 5 |
| `status` | `PLANNED`, `WATCHING`, `WATCHED` |
| `minRating` | Decimal 1-10; excludes unrated movies |
| `sort` | `added_desc`, `added_asc`, `title_asc`, `title_desc`, `year_desc`, `year_asc`, `rating_desc`, `rating_asc` |

Unrated movies and missing/invalid added dates stay last in both sort directions.
Ties use lowercase title, exact title, then ID ascending with locale-independent
lexical comparisons. Querying/sorting never rewrites the file. Unknown/repeated
parameters, blank values other than search and invalid ranges/sorts return 400.

```powershell
curl.exe "http://localhost:5000/api/movies?search=INTER&sort=title_asc"
curl.exe "http://localhost:5000/api/movies?genre=Science%20fiction&releaseYear=2014&status=WATCHED&minRating=8.5&sort=rating_desc"
```

Genre/year choices come from the complete collection. Clear filters restores
default results; controls reset when leaving All Movies. The minimum-rating UI
provides whole-number thresholds while the API also accepts decimals.

## Movie data model and input validation

| Field | Type, default and validation |
| --- | --- |
| `id` | Server-generated UUID v4; cannot be supplied or changed by clients |
| `title` | Required non-empty trimmed string |
| `releaseYear` | Required integer, 1888 through current year + 5 |
| `genre` | Required non-empty trimmed string; one genre label per movie |
| `duration` | Positive finite numeric minutes or `null` (default); decimals allowed |
| `director` | Trimmed string, default `""` |
| `posterUrl` | String, default `""`; form accepts full HTTP/HTTPS URLs; display also supports legacy local public assets |
| `description` | Trimmed string, default `""` |
| `status` | `PLANNED` (default), `WATCHING` or `WATCHED` |
| `rating` | Finite number 1-10, including decimals, or `null` (default) |
| `review` | Trimmed string, default `""` |
| `isFavorite` | Boolean, default `false` |
| `addedDate` | Server-generated UTC ISO timestamp; cannot be supplied or changed |
| `watchedDate` | `null` (default), valid `YYYY-MM-DD`, or ISO timestamp with seconds and timezone; normalized to UTC |

Required fields cannot become blank or null. Optional text fields accept empty
strings, not null. Numeric strings are rejected by the backend; the form converts
its inputs before submission. Unsupported fields, empty PUT bodies and incorrect
types are rejected. Updates validate only supplied fields: omitted values remain
unchanged, and explicit null clears a nullable field. Unchanged edits send no PUT;
unchanged watched days preserve their full saved ISO timestamp.

Date validation checks actual calendar days and leap years rather than accepting
JavaScript's date overflow. Timestamp fractions allow up to three decimal places;
ambiguous dates and timestamps without a timezone are rejected. Future watched
dates are allowed by the existing contract. Details/history display dates in UTC.

Poster URLs must point directly to image content, not a movie webpage or image
search result. Valid entered URLs are fetched by the browser without sending the
page's referrer. Missing/invalid URLs and load/decode failures use a local,
accessible placeholder. A syntactically valid URL may still fail if its host is
offline, blocks embedding, requires credentials or returns HTML. The application
does not scrape, proxy or fetch movie metadata from an external API.

## JSON storage and persistence

`server/data/movies.json` is the persistent collection. Its path is resolved from
the storage module. An absent file is initialized exclusively as an empty array;
existing contents, including invalid JSON, are never overwritten at initialization.
Startup validates storage before accepting requests.

The shared storage service serializes reads and entire read-modify-write operations
within one Node process. Overlapping reads share a file read but parse independent
arrays. Mutations use the latest saved array, write a uniquely named temporary
file in the same directory, and rename it over the original only after completion.
Failed writes preserve the original; cleanup errors are surfaced. Queue failures
do not block later operations. Updates merge and deletes check existence inside
the queue, preventing lost partial updates or resurrection of deleted records.

`readMovies()` reads a snapshot. `mutateMovies(callback)` passes the current array
to a synchronous/asynchronous callback which must return an array. The callback
must not call storage methods itself, because it already holds the queue.
Do not run multiple backend processes writing the same file. Corrupt/non-array
JSON requires manual repair from a backup, never automatic reset.

## Statistics response and calculation rules

`GET /api/statistics` reads the complete collection once and ignores active search
or filters. It is read-only and returns these fields:

| Fields | Meaning |
| --- | --- |
| `totalMovies`, `plannedMovies`, `watchingMovies`, `watchedMovies` | Complete collection and exact known-status counts |
| `watchlistCount`, `favoriteMovies`, `ratedMovies` | Planned + Watching; strict favorite booleans; eligible ratings |
| `averageRating`, `completionPercentage`, `totalWatchedDuration` | Mean or null; watched percentage; numeric watched minutes |
| `genreDistribution` | Array of `{ genre, count }` |
| `statusDistribution` | Array of `{ status, count }`, Planned/Watching/Watched order |
| `monthlyActivity` | Six oldest-to-newest `{ month: "YYYY-MM", count }` entries |
| `recentlyAddedMovies` | Up to five full stored movie objects |

- Ratings include finite numeric 1-10 values across all statuses. Missing, null,
  nonnumeric and invalid legacy ratings are excluded; no ratings means `null`.
  API precision is retained; the display rounds the mean to two decimals.
- Completion is Watched / Total x 100, zero-safe; display uses one decimal place.
  Total counts every stored entry; invalid legacy statuses do not count toward
  any known status. Favorites require `isFavorite === true` regardless of status.
- Watched time sums only finite positive numeric durations of watched movies.
  Unknown durations contribute nothing. API minutes retain decimals; displayed
  hours/minutes round the total once to the nearest minute.
- Genre names are trimmed and lowercased for grouping, sorted lexically. Missing
  or invalid genres become `unspecified`. Display capitalization does not change
  API keys or stored data; one label is not split into multiple genres.
- Activity includes watched movies with valid explicit watched dates, grouped by
  UTC calendar month. Exactly the latest six months include the current month,
  missing zero months and year transitions. Added dates never substitute for
  missing watched dates. Dates outside the six-month window do not contribute.
- Recent movies sort by valid added date descending, then lowercase title, exact
  title and ID ascending; invalid/missing dates sort last without changing storage.
- Empty collections return zero totals, null average, empty genre/recent arrays,
  three zero status entries and six zero month entries.

Charts include full text counts, contrasting legends and tooltips. Genre axis
labels shorten long names while preserving their full names in summaries;
monthly axes display month and year in UTC. Statistics are cached per frontend
session with mutation invalidation, not polled for external edits.

## Automated testing and verification

From the repository root, using the existing test infrastructure:

```powershell
npm --prefix server test
npm --prefix client run build
node --test client/test/*.test.js
node client/node_modules/oxlint/bin/oxlint server/src server/test
npm --prefix client run lint
git diff --check
Get-FileHash server/data/movies.json -Algorithm SHA256
```

The backend has no separate lint script; the explicit Node command reuses the
already installed frontend Oxlint executable. No additional dependency is needed.
The build must precede frontend browser tests. If browser detection fails, set:

```powershell
$env:MOVIE_WATCHLIST_BROWSER = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
node --test client/test/*.test.js
Remove-Item Env:MOVIE_WATCHLIST_BROWSER
```

Browser tests explicitly skip when no executable is available; they do not silently
claim coverage. Tests use temporary backend copies, isolated JSON files or in-memory
fixtures and close their servers/processes. They never mutate the real collection.

Verified Task 06 results on Windows with Node 22.17.1 and npm 10.9.2:

| Check | Passed | Failed | Skipped |
| --- | --- | --- | --- |
| Backend automated tests | 68 | 0 | 0 |
| Frontend automated tests | 86 | 0 | 0 |
| Existing Postman fixture assertion tests (included in backend total) | 2 | 0 | 0 |

Backend lint, frontend lint, the Vite production build and `git diff --check` all
passed. The Task 05 baseline of 60 backend and 81 frontend tests was preserved;
focused production and UI regressions increased the totals. Personal movie data's
SHA-256 was unchanged before and after testing. Interactive Postman execution and
human screen-reader evaluation remain manual checks.

Coverage includes validation, CRUD, restart persistence, concurrent/atomic file
operations, search/filter/sort behavior, ratings/reviews/status/favorites, all
statistics rules, calendar boundaries, mutation synchronization, cancellation,
loading/empty/error/retry states and fixture-based Postman assertions. New checks
exercise production startup, direct route refreshes, missing assets, protected
paths, manually entered image URLs, unavailable images, keyboard dialogs, form
labels and all nine pages at 393, 768, 1024 and 1440 pixels. Browser diagnostics
capture console warnings/errors, uncaught exceptions and failed requests rather
than suppressing them. Intentional image/record 404s remain visible in DevTools.

## Postman API testing

Import both JSON files in `postman/` and select **Movie Watchlist - Local**. Its
exported environment has `baseUrl = http://localhost:5000` and an empty `movieId`.
Change baseUrl only when deliberately targeting another local server.

- **Search, Filtering and Sorting (read-only):** GET-only combined filters, all
  eight sorts, no matches and invalid-query assertions.
- **Dashboard and Statistics (read-only):** run its four GET requests in order.
  They capture the collection as a fixture, check statistics and filter
  independence, then confirm unchanged records and clear the temporary fixture
  variable. Avoid concurrent edits during these snapshot assertions.
- The original eight CRUD requests create, edit and delete a record. Use them
  only against a disposable backend copy, never the personal local collection.
  Expected statuses are 200, 200, 201, 200, 200, 200, 400 and 404. Creation stores
  a validated UUID v4 in `movieId`; deletion retains it for the final 404 check.
  Clear movieId before re-exporting the environment.

The existing statistics Postman assertion scripts also execute against isolated
fixtures in the backend automated tests. An interactive Postman run remains a
manual demonstration step; no destructive collection run is needed for testing.

## Troubleshooting

| Symptom | Check or action |
| --- | --- |
| Frontend says movie service cannot be reached | Start backend on 5000; check its terminal and Network tab; use Try again |
| Vite proxy returns HTTP 500/502 | Confirm backend is running and the proxy target remains localhost:5000 |
| Address already in use | Stop the existing process; dev and production backends cannot share 5000 |
| Production reports missing build | Run the frontend build before start:production; do not serve the source directory |
| Direct page refresh fails | Use the Express production URL, not a generic static file server |
| Missing JS/CSS returns 404 | Rebuild/restart and refresh; the server correctly avoids returning HTML for missing assets |
| Poster does not load | Verify a direct HTTP/HTTPS image URL and host availability; webpage URLs are not images |
| Expected 404 appears in DevTools | A missing image/movie is a real HTTP failure; the UI still provides a fallback or missing-record message |
| API returns Internal server error | Read server diagnostics; verify permissions and JSON array validity without resetting personal data |
| External changes are absent in dashboard | Reload; only confirmed mutations in the current frontend session invalidate its cache |
| Browser tests skip | Install/use an existing supported browser and set MOVIE_WATCHLIST_BROWSER |

## Known limitations and future enhancements

The collection is local to one JSON file and one backend process; there is no
cross-process locking or multi-user isolation. Large collections are read in full
without pagination. There is no scheduled refresh for external file edits or a
calendar-month rollover on an idle page; reload to see them. Remote poster hosts
remain outside the application's control. Filter selections are not persisted
across page visits. Syntax/type validation cannot verify that a title, release
year or review is factually correct.

Possible later improvements include explicit JSON export/import with backup and
validation, pagination for larger personal collections, optional local poster
management, saved filter preferences, and additional accessibility/user testing.
These are ideas, not completed features.

## Proposal compliance and manual acceptance

| Requirement | Implementation and verification |
| --- | --- |
| Required technology stack and Browser -> React -> Express -> JSON architecture | Present in source, package manifests and project tooling |
| Create/view/edit/delete; all 14 model fields; six required REST endpoints | Implemented; API, validation, persistence and browser tests |
| Planned/Watching/Watched, completion dates, favorites | Implemented; collection membership and mutation tests |
| Decimal 1-10 ratings and editable reviews | Implemented; validation and edit workflow tests |
| Title search, genre/year/status/rating filters and sorting | Implemented; combined-query and browser tests |
| Dashboard totals, average, recent movies and completion | Implemented; rendering, API and synchronization tests |
| Genre/activity/time statistics with Recharts | Implemented; aggregation, date-boundary and chart tests |
| Nine required pages and shared Add/Edit form | Implemented; route and four-width browser coverage |
| Serialized operations, atomic writes and corruption protection | Preserved; storage and concurrent-mutation tests |
| Local production startup and direct frontend navigation | Implemented; isolated process/startup and production browser tests |
| Excluded features | No authentication, database, external movie API, streaming or payments introduced |

Automated checks verify behavior and layout bounds. A human should still confirm
visual preference, screen-reader announcements and the availability of any real
remote poster hosts. For the final demonstration:

- Open all nine pages at the four documented viewport widths; inspect spacing,
  long text, chart labels and poster fallbacks.
- Navigate using Tab/Shift+Tab, activate the skip link, open/close mobile navigation,
  and Cancel/Escape the delete dialog without deleting personal records.
- In a disposable test collection, create/edit/delete a movie; reject blank titles,
  invalid ratings/statuses; verify dates, reviews, favorites and combined filters.
- Check dashboard/statistics after each mutation and after a backend restart;
  verify loading, empty, error/retry and missing-record states.
- Build/start production, refresh a details/statistics route, check read-only API
  responses and JSON 404s, and run the read-only Postman folders.
- Compare the real movies.json SHA-256 before and after testing. Never seed,
  overwrite or run mutating Postman requests against personal records.
