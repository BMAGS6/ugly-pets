import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { open_database } from '../src/db/database.js';

/**
 * Opens an isolated in-memory database for a test.
 */
function create_test_database(t)
{
    const db = open_database(':memory:');

    t.after(() => db.close());

    return db;
}

/**
 * Inserts a test user and returns its generated ID.
 *
 * The password hash here is only a test fixture.
 * Real password hashing will be implemented separately.
 */
function insert_user(db, username)
{
    const result = db.prepare(`
        INSERT INTO users (username, password_hash)
        VALUES (?, ?)
    `).run(username, 'test-password-hash');

    return Number(result.lastInsertRowid);
}

/**
 * Inserts a test pet and returns its generated ID.
 */
function insert_pet(db, owner_id)
{
    const result = db.prepare(`
        INSERT INTO pets (owner_id, name, image_path)
        VALUES (?, ?, ?)
    `).run(owner_id, 'Test Pet', 'test-pet.jpg');

    return Number(result.lastInsertRowid);
}

test('Database initializes all required tables', t =>
{
    const db = create_test_database(t);

    const tables = db.prepare(`
        SELECT name
        FROM sqlite_schema
        WHERE type = ?
        ORDER BY name
    `).all('table');

    assert.deepEqual(
        tables.map(table => table.name),
        ['pets', 'users', 'votes']
    );
});

test('Database rejects duplicate usernames', t =>
{
    const db = create_test_database(t);

    insert_user(db, 'testuser');

    assert.throws(
        () => insert_user(db, 'testuser'),
        /UNIQUE constraint failed/i
    );
});

test('Database enforces one vote per user per pet', t =>
{
    const db = create_test_database(t);

    const owner_id = insert_user(db, 'owner');
    const voter_id = insert_user(db, 'voter');
    const second_voter_id = insert_user(db, 'voter2');
    const pet_id = insert_pet(db, owner_id);

    const vote = db.prepare(`
        INSERT INTO votes (user_id, pet_id)
        VALUES (?, ?)
    `);

    vote.run(voter_id, pet_id);

    // A duplicate vote must be rejected.
    assert.throws(
        () => vote.run(voter_id, pet_id),
        /UNIQUE constraint failed/i
    );

    // A different user may vote for the same pet.
    vote.run(second_voter_id, pet_id);

    const result = db.prepare(`
        SELECT COUNT(*) AS count
        FROM votes
        WHERE pet_id = ?
    `).get(pet_id);

    assert.equal(result.count, 2);
});

test('Database enforces foreign key relationships', t =>
{
    const db = create_test_database(t);

    // A pet cannot belong to a nonexistent user.
    assert.throws(
        () => insert_pet(db, 999),
        /FOREIGN KEY constraint failed/i
    );

    const owner_id = insert_user(db, 'owner');
    const pet_id = insert_pet(db, owner_id);

    const vote = db.prepare(`
        INSERT INTO votes (user_id, pet_id)
        VALUES (?, ?)
    `);

    // A nonexistent user cannot vote.
    assert.throws(
        () => vote.run(999, pet_id),
        /FOREIGN KEY constraint failed/i
    );

    // A nonexistent pet cannot receive votes.
    assert.throws(
        () => vote.run(owner_id, 999),
        /FOREIGN KEY constraint failed/i
    );
});

test('Database preserves records across connections', t =>
{
    const directory = mkdtempSync(
        join(tmpdir(), 'ugly-pets-test-')
    );

    const path = join(directory, 'test.sqlite');

    t.after(() =>
    {
        rmSync(directory, { recursive: true, force: true });
    });

    // Create the database and persist some records.
    const first = open_database(path);

    try
    {
        const user_id = insert_user(first, 'persistentuser');
        const pet_id = insert_pet(first, user_id);

        first.prepare(`
            INSERT INTO votes (user_id, pet_id)
            VALUES (?, ?)
        `).run(user_id, pet_id);
    }
    finally
    {
        first.close();
    }

    // Reopen the database and initialize the schema again.
    const second = open_database(path);

    try
    {
        const user = second.prepare(`
            SELECT username FROM users
        `).get();

        assert.equal(user.username, 'persistentuser');

        const pets = second.prepare(`
            SELECT COUNT(*) AS count FROM pets
        `).get();

        const votes = second.prepare(`
            SELECT COUNT(*) AS count FROM votes
        `).get();

        assert.equal(pets.count, 1);
        assert.equal(votes.count, 1);
    }
    finally
    {
        second.close();
    }
});
