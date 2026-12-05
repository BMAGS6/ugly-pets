BEGIN;

CREATE TABLE IF NOT EXISTS users
(
    id            INTEGER PRIMARY KEY,
    username      TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at    TEXT NOT NULL
        DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),

    CHECK (length(username) BETWEEN 3 AND 20)
) STRICT;

CREATE TABLE IF NOT EXISTS pets
(
    id         INTEGER PRIMARY KEY,
    owner_id   INTEGER NOT NULL,
    name       TEXT NOT NULL,
    image_path TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL
        DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),

    FOREIGN KEY (owner_id) REFERENCES users(id),
    CHECK (length(name) BETWEEN 1 AND 40)
) STRICT;

CREATE TABLE IF NOT EXISTS votes
(
    user_id    INTEGER NOT NULL,
    pet_id     INTEGER NOT NULL,
    created_at TEXT NOT NULL
        DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),

    PRIMARY KEY (user_id, pet_id),
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (pet_id) REFERENCES pets(id)
) STRICT;

-- Support efficient pet ownership lookups.
CREATE INDEX IF NOT EXISTS idx_pets_owner
    ON pets(owner_id);

-- Support chronological feed queries.
CREATE INDEX IF NOT EXISTS idx_pets_created_at
    ON pets(created_at DESC, id DESC);

-- Support vote counting and leaderboard queries.
CREATE INDEX IF NOT EXISTS idx_votes_pet
    ON votes(pet_id);

COMMIT;
