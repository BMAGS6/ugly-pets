import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

import {
    start_test_server
} from '../test-support/http.js';

import {
    issue_token
} from '../src/services/tokens.js';

/**
 * Creates an authenticated test identity.
 *
 * Authentication itself is tested elsewhere, so these tests
 * can create users directly without repeating password hashing.
 */
function create_user(db, jwt_secret, username)
{
    const user = db.prepare(`
        INSERT INTO users (username, password_hash)
        VALUES (?, ?)
        RETURNING id, username
    `).get(username, 'test-password-hash');

    return {
        id: user.id,
        username: user.username,
        token: issue_token(user.id, jwt_secret)
    };
}

/**
 * Inserts a pet fixture with a deterministic timestamp.
 *
 * These tests exercise voting and metadata queries rather
 * than photo retrieval, so physical images are unnecessary.
 */
function create_pet(
    db,
    owner_id,
    name = 'Test Pet',
    created_at = '2026-01-01T00:00:00.000Z'
)
{
    const row = db.prepare(`
        INSERT INTO pets (
            owner_id,
            name,
            image_path,
            created_at
        )
        VALUES (?, ?, ?, ?)
        RETURNING id
    `).get(
        owner_id,
        name,
        `${randomUUID()}.png`,
        created_at
    );

    return row.id;
}

function auth_headers(user)
{
    return {
        Authorization: `Bearer ${user.token}`
    };
}

function cast_vote(url, user, pet_id)
{
    return fetch(`${url}/api/pets/${pet_id}/vote`, {
        method: 'PUT',
        headers: auth_headers(user)
    });
}

function get_leaderboard(url, user)
{
    return fetch(`${url}/api/leaderboard`, {
        headers: auth_headers(user)
    });
}

function count_votes(db, pet_id)
{
    return db.prepare(`
        SELECT COUNT(*) AS count
        FROM votes
        WHERE pet_id = ?
    `).get(pet_id).count;
}

test('Casting a vote updates the pet and feed vote count', async t =>
{
    const { url, db, jwt_secret } = await start_test_server(t);

    const user = create_user(db, jwt_secret, 'testuser');
    const pet_id = create_pet(db, user.id);

    const response = await cast_vote(url, user, pet_id);

    assert.equal(response.status, 200);

    const pet = await response.json();

    assert.equal(pet.id, pet_id);
    assert.equal(pet.voteCount, 1);
    assert.equal(pet.name, 'Test Pet');

    assert.deepEqual(pet.owner, {
        id: user.id,
        username: user.username
    });

    assert.deepEqual(Object.keys(pet).sort(), [
        'createdAt',
        'id',
        'imageUrl',
        'name',
        'owner',
        'voteCount'
    ]);

    assert.equal(count_votes(db, pet_id), 1);

    const feed = await fetch(`${url}/api/pets`, {
        headers: auth_headers(user)
    });

    assert.equal(feed.status, 200);

    const { items } = await feed.json();

    assert.equal(items[0].voteCount, 1);
});

test('Repeated votes are idempotent', async t =>
{
    const { url, db, jwt_secret } = await start_test_server(t);

    const user = create_user(db, jwt_secret, 'testuser');
    const pet_id = create_pet(db, user.id);

    for (let i = 0; i < 5; i++)
    {
        const response = await cast_vote(url, user, pet_id);

        assert.equal(response.status, 200);
        assert.equal((await response.json()).voteCount, 1);
    }

    assert.equal(count_votes(db, pet_id), 1);
});

test('Different users can vote for the same pet', async t =>
{
    const { url, db, jwt_secret } = await start_test_server(t);

    const first = create_user(db, jwt_secret, 'firstuser');
    const second = create_user(db, jwt_secret, 'seconduser');

    const pet_id = create_pet(db, first.id);
    const other_pet_id = create_pet(db, first.id, 'Another Pet');

    const first_vote = await cast_vote(url, first, pet_id);

    assert.equal(first_vote.status, 200);
    assert.equal((await first_vote.json()).voteCount, 1);

    const second_vote = await cast_vote(url, second, pet_id);

    assert.equal(second_vote.status, 200);
    assert.equal((await second_vote.json()).voteCount, 2);

    // The same user may vote for another pet.
    const other_vote = await cast_vote(url, first, other_pet_id);

    assert.equal(other_vote.status, 200);
    assert.equal((await other_vote.json()).voteCount, 1);

    assert.equal(count_votes(db, pet_id), 2);
    assert.equal(count_votes(db, other_pet_id), 1);
});

test('Concurrent duplicate voting requests create only one vote', async t =>
{
    const { url, db, jwt_secret } = await start_test_server(t);

    const user = create_user(db, jwt_secret, 'testuser');
    const pet_id = create_pet(db, user.id);

    const responses = await Promise.all(
        Array.from(
            { length: 10 },
            () => cast_vote(url, user, pet_id)
        )
    );

    for (const response of responses)
    {
        assert.equal(response.status, 200);
        assert.equal((await response.json()).voteCount, 1);
    }

    assert.equal(count_votes(db, pet_id), 1);
});

test('Voting rejects nonexistent and invalid pet identifiers', async t =>
{
    const { url, db, jwt_secret } = await start_test_server(t);

    const user = create_user(db, jwt_secret, 'testuser');

    const invalid_ids = [
        '999',
        '0',
        '-1',
        '1.5',
        'abc',
        '9007199254740992'
    ];

    for (const id of invalid_ids)
    {
        const response = await cast_vote(url, user, id);

        assert.equal(response.status, 404);

        assert.deepEqual(await response.json(), {
            error: 'Pet not found.'
        });
    }

    const row = db.prepare(`
        SELECT COUNT(*) AS count FROM votes
    `).get();

    assert.equal(row.count, 0);
});

test('Voting and leaderboard endpoints require authentication', async t =>
{
    const { url } = await start_test_server(t);

    const vote = await fetch(`${url}/api/pets/1/vote`, {
        method: 'PUT'
    });

    const leaderboard = await fetch(`${url}/api/leaderboard`);

    assert.equal(vote.status, 401);
    assert.equal(leaderboard.status, 401);

    assert.equal(typeof (await vote.json()).error, 'string');
    assert.equal(typeof (await leaderboard.json()).error, 'string');
});

test('Leaderboard ranks the top ten pets with correct tie-breaking', async t =>
{
    const { url, db, jwt_secret } = await start_test_server(t);

    const first = create_user(db, jwt_secret, 'firstuser');
    const second = create_user(db, jwt_secret, 'seconduser');
    const third = create_user(db, jwt_secret, 'thirduser');

    const pets = [];

    // The first pet was uploaded later than the next two.
    // Pets 2 and 3 have identical upload timestamps.
    const dates = [
        '2026-01-02T00:00:00.000Z',
        '2026-01-01T00:00:00.000Z',
        '2026-01-01T00:00:00.000Z'
    ];

    for (let i = 0; i < 12; i++)
    {
        pets.push(create_pet(
            db,
            first.id,
            `Pet ${i + 1}`,
            dates[i] ?? '2026-01-03T00:00:00.000Z'
        ));
    }

    const insert_vote = db.prepare(`
        INSERT INTO votes (user_id, pet_id)
        VALUES (?, ?)
    `);

    // Pets 1, 2 and 3 each receive two votes.
    for (const pet_id of pets.slice(0, 3))
    {
        insert_vote.run(first.id, pet_id);
        insert_vote.run(second.id, pet_id);
    }

    // Pet 4 receives three votes and must rank first.
    insert_vote.run(first.id, pets[3]);
    insert_vote.run(second.id, pets[3]);
    insert_vote.run(third.id, pets[3]);

    const response = await get_leaderboard(url, first);

    assert.equal(response.status, 200);

    const { items } = await response.json();

    assert.equal(items.length, 10);

    assert.deepEqual(
        items.map(pet => pet.id),
        [
            pets[3],
            pets[1],
            pets[2],
            pets[0],
            ...pets.slice(4, 10)
        ]
    );

    assert.deepEqual(
        items.map(pet => pet.voteCount),
        [3, 2, 2, 2, 0, 0, 0, 0, 0, 0]
    );

    // The next leaderboard request must reflect new votes.
    for (const user of [first, second, third])
    {
        const vote = await cast_vote(url, user, pets[1]);

        assert.equal(vote.status, 200);
        await vote.json();
    }

    const updated = await get_leaderboard(url, first);

    assert.equal(updated.status, 200);

    const updated_items = (await updated.json()).items;

    assert.equal(updated_items[0].id, pets[1]);
    assert.equal(updated_items[0].voteCount, 3);
});

test('Leaderboard returns an empty array when no pets exist', async t =>
{
    const { url, db, jwt_secret } = await start_test_server(t);

    const user = create_user(db, jwt_secret, 'testuser');
    const response = await get_leaderboard(url, user);

    assert.equal(response.status, 200);

    assert.deepEqual(await response.json(), {
        items: []
    });
});
