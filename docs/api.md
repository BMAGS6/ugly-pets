# Ugly Pets REST API

The default development base URL is:

    http://127.0.0.1:3000

The Android emulator reaches the host server through:

    http://10.0.2.2:3000

## Authentication

Protected endpoints require the following HTTP header:

    Authorization: Bearer <token>

Tokens are valid for seven days.

## Endpoints

| Method | Path | Authentication | Success |
|--------|------|----------------|---------|
| POST | /api/auth/register | No | 201 |
| POST | /api/auth/login | No | 200 |
| GET | /api/pets | Yes | 200 |
| POST | /api/pets | Yes | 201 |
| PUT | /api/pets/:id/vote | Yes | 200 |
| GET | /api/leaderboard | Yes | 200 |
| GET | /uploads/:filename | No | 200 |

## Account Registration and Login

Both endpoints accept a JSON object containing:

- username: 3 to 20 characters.
- password: At least 8 characters.

Successful responses contain a token and a public user object.
Duplicate registration returns 409. Incorrect credentials
return 401. Invalid registration input returns 400.

## Pet Objects

Every pet object contains:

- id: Numeric pet identifier.
- name: Pet name.
- imageUrl: Relative URL of the uploaded photograph.
- owner: Object containing id and username.
- voteCount: Number of recorded votes.
- createdAt: UTC timestamp.

## Pet Feed

GET /api/pets returns an object containing an items array.

Pets are ordered by upload time, newest first.

## Photo Upload

POST /api/pets accepts multipart/form-data containing:

- name: Pet name, 1 to 40 characters.
- photo: JPEG or PNG image, maximum 5 MiB.

The endpoint returns the newly created pet object.

Invalid uploads return 400.

## Voting

PUT /api/pets/:id/vote records an ugly vote from the
authenticated user.

No request body is required.

Repeated requests from the same user for the same pet are
idempotent and do not increase the vote count.

The endpoint returns the updated pet object.

A nonexistent pet returns 404.

## Leaderboard

GET /api/leaderboard returns an object containing an items
array of at most ten pets.

Ordering is determined by:

1. Vote count, descending.
2. Upload timestamp, ascending.
3. Pet ID, ascending.

Clients determine the displayed rank from the array index
plus one.

## Photo Retrieval

GET /uploads/:filename returns the original image bytes
with an appropriate image content type.

Missing photographs return 404.

## Errors

All error responses contain a user-facing JSON error field.

Example:

    {"error":"Pet not found."}

Protected endpoints return 401 when authentication is
missing, invalid, or expired.
