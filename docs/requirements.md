# Requirements Tracking

All mandatory features have been implemented. The following records implementation and development evidence; it is not a claim that every possible input or clean-machine configuration has been tested. Complete the remaining confirmation steps in [final-verification.md](final-verification.md) before submission.

| ID | Requirement | Evidence / verification |
|----|-------------|-------------------------|
| A1 | Registration and validation | Android registration and backend validation/duplicate-account tests |
| A2 | Sign-in and credential errors | Android sign-in and backend incorrect-credentials tests |
| A3 | Persistent client session and sign-out | SessionManager and sign-out navigation; reconfirm force-stop/relaunch |
| A4 | Protected functionality | JWT middleware and missing/invalid/expired token tests; photo retrieval is the specified exception |
| P1 | Named pet and system photo picker | Successful emulator photo selection, preview and upload flow |
| P2 | JPEG/PNG and size validation | Valid/invalid format tests and exact 5 MiB boundary tests |
| P3 | Newest-first feed with photo, name, owner and votes | Backend ordering test and emulator feed demonstration |
| V1 | Authenticated voting | Emulator votes and corresponding SQLite records |
| V2 | One vote per user per pet | Composite primary key, duplicate and concurrent vote tests |
| V3 | Immediate count update | Feed uses returned pet object; emulator voting demonstration |
| L1 | Current top-ten leaderboard | Backend ten-item limit and emulator ranked list |
| L2 | Earlier uploads win ties | Automated leaderboard ordering and tie-breaking test |
| B1 | Koa and @koa/router | Server dependencies and application routing |
| B2 | Persistent SQLite users, pets and votes | Schema and persistence tests; reconfirm complete server restart |
| B3 | Unique user/pet voting pair | Composite primary key and constraint tests |
| B4 | Argon2 or bcrypt hashes | Argon2id hash and response-shape tests |
| B5 | JWT expiry and protected routes | Seven-day token and authentication tests |
| B6 | Multipart upload and disk storage | Upload tests and successful Android upload |
| B7 | Input validation and JSON errors | API error handling and invalid input tests |
| B8 | Parameterized SQL | Bound parameters in database queries |
| B9 | npm install and npm start | Development server startup; reconfirm from a clean clone |
| M1 | Kotlin, minimum SDK 26 | Gradle configuration and successful Android debug build; clean-clone check pending |
| M2 | Consistent UI toolkit | XML Views and Material components across all screens |
| M3 | Volley and Picasso; asynchronous networking | API client, multipart request and image adapters |
| M4 | JWT in SharedPreferences | SessionManager and authenticated requests |
| M5 | Network failure messages without crashes | Implemented error handlers; reconfirm with server stopped |
| M6 | One API base URL | `network/ApiConfig.kt` |

## Additional deliverables

- Seven REST API endpoints and four Android screens implemented and exercised during development.
- Root README documents both components and emulator configuration.
- Regular Git commits record development progress.
- GitHub Actions backend test matrix configured; check latest run before submission.
- Optional native C23/POSIX integrity checker and isolated integration tests included.

## Development verification baseline

The last recorded full backend run passed 34 tests. Android debug assembly and JVM unit tests succeeded, and the four screens were demonstrated on an emulator. Re-run tests against the submission revision rather than relying on these historical results.
