# Requirements Tracking

A requirement is considered complete only when its implementation
has been verified through appropriate testing.

## Accounts

- [ ] A1 - Registration with username and password validation.
- [ ] A2 - Sign-in with appropriate credential errors.
- [ ] A3 - Persistent client session and sign-out.
- [ ] A4 - Authentication required for protected functionality.

## Pets

- [ ] P1 - Add a named pet using the system photo picker.
- [ ] P2 - Accept only JPEG and PNG images up to 5 MB.
- [ ] P3 - Display all pets in reverse chronological order.

## Voting

- [ ] V1 - Allow authenticated users to vote on pets.
- [ ] V2 - Enforce one vote per user per pet on the server.
- [ ] V3 - Update the displayed vote count immediately.

## Leaderboard

- [ ] L1 - Display the current top 10 pets when opened.
- [ ] L2 - Resolve ties in favor of earlier uploads.

## Backend

- [ ] B1 - Use Koa and @koa/router.
- [ ] B2 - Persist users, pets, and votes in SQLite.
- [ ] B3 - Enforce vote uniqueness with a database constraint.
- [ ] B4 - Store only bcrypt or Argon2 password hashes.
- [ ] B5 - Issue expiring JWTs and protect routes with middleware.
- [ ] B6 - Validate multipart uploads and store photos on disk.
- [ ] B7 - Validate input and return standardized JSON errors.
- [ ] B8 - Use parameterized SQL queries.
- [ ] B9 - Start successfully using npm install and npm start.

## Android

- [ ] M1 - Kotlin application targeting minimum SDK 26.
- [ ] M2 - Use a consistent UI toolkit.
- [ ] M3 - Use Volley and Picasso without blocking the main thread.
- [ ] M4 - Store authentication tokens in SharedPreferences.
- [ ] M5 - Display network errors without crashing.
- [ ] M6 - Define the API base URL in exactly one place.

## Additional Deliverables

- [ ] Implement all seven specified API endpoints.
- [ ] Implement all four required Android screens.
- [ ] Document server installation and execution.
- [ ] Document Android configuration and execution.
- [ ] Verify persistence across server restarts.
- [ ] Complete end-to-end testing.
- [ ] Maintain regular, meaningful Git commits.

## Optional Enhancements

- [ ] Automated continuous integration.
- [ ] Native C database and storage integrity checker.
