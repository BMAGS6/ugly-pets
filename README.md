# Ugly Pets

A full-stack pet photo sharing and voting application developed
for the Survey of Programming Languages course at Johnson &
Wales University.

Users can register, sign in, upload photographs of their pets,
vote on pets, and view a ranked leaderboard.

## Architecture

- Backend: Node.js and Koa
- Database: SQLite
- Frontend: Native Android application written in Kotlin
- Authentication: JSON Web Tokens
- Photo storage: Server filesystem

## Repository Structure

- `server/` - REST API and persistent data management.
- `android/` - Native Android client.
- `docs/` - Project documentation and requirements.

## Development Status

This project is currently under development.

Build and execution instructions will be added as the
individual components are implemented.

## Backend Development

### Prerequisites

- Node.js 24 or newer
- npm

### Installation

From the repository root:

    cd server
    npm install

### Running the Server

    npm start

The server listens on http://127.0.0.1:3000 by default.
The HOST and PORT environment variables can override
the listening address and port.

To invoke the server directly:

    node src/server.js

### Development Mode

    npm run dev

### Running Tests

    npm test

### Database

SQLite is initialized automatically when the server starts.

Persistent data is stored in server/data/ugly-pets.sqlite.
The schema is defined in server/src/db/schema.sql.

Automated tests use isolated databases and do not modify
the application's persistent database.

## Requirements

See [Requirements Tracking](docs/requirements.md) for
implementation progress and acceptance criteria.

## Authentication

Passwords are hashed using Argon2id.

The API issues signed JSON Web Tokens (JWTs) with a
seven-day expiration period.

A cryptographically random signing secret is automatically
generated and persisted in server/data/jwt-secret.

The JWT_SECRET environment variable may be used to configure
an alternative high-entropy secret of at least 32 bytes.

Registration and sign-in are public endpoints. All other
implemented API functionality requires a valid bearer token,
except photo retrieval.

Never commit the database, uploaded photographs, or signing
secret to the repository.

Local HTTP is intended for development only. A production
deployment must use HTTPS.
