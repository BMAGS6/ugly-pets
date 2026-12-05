import { test } from 'node:test';
import assert from 'node:assert/strict';

import argon2 from 'argon2';
import jwt from 'jsonwebtoken';

import {
    start_test_server,
    post_json
} from '../test-support/http.js';

const credentials = {
    username: 'testuser',
    password: 'example-password'
};

function register(url, body = credentials)
{
    return post_json(url, '/api/auth/register', body);
}

function login(url, body = credentials)
{
    return post_json(url, '/api/auth/login', body);
}

test('Registration creates an account and issues a JWT', async t =>
{
    const { url, db, jwt_secret } = await start_test_server(t);

    const response = await register(url);

    assert.equal(response.status, 201);

    const body = await response.json();

    assert.deepEqual(
        Object.keys(body).sort(),
        ['token', 'user']
    );

    assert.deepEqual(body.user, {
        id: 1,
        username: credentials.username
    });

    const payload = jwt.verify(body.token, jwt_secret, {
        algorithms: ['HS256']
    });

    assert.equal(payload.sub, String(body.user.id));
    assert.equal(payload.exp - payload.iat, 7 * 24 * 60 * 60);

    const user = db.prepare(`
        SELECT password_hash
        FROM users
        WHERE id = ?
    `).get(body.user.id);

    assert.notEqual(user.password_hash, credentials.password);
    assert.match(user.password_hash, /^\$argon2id\$/);

    assert.equal(
        await argon2.verify(
            user.password_hash,
            credentials.password
        ),
        true
    );
});

test('Registration rejects invalid input', async t =>
{
    const { url } = await start_test_server(t);

    const invalid_inputs = [
        { username: 'ab', password: credentials.password },
        { username: 'a'.repeat(21), password: credentials.password },
        { username: credentials.username, password: 'short' },
        { username: 123, password: credentials.password },
        { username: credentials.username, password: null },
        {}
    ];

    for (const input of invalid_inputs)
    {
        const response = await register(url, input);

        assert.equal(response.status, 400);
        assert.equal(typeof (await response.json()).error, 'string');
    }

    const malformed = await fetch(`${url}/api/auth/register`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: '{"username":'
    });

    assert.equal(malformed.status, 400);
    assert.equal(typeof (await malformed.json()).error, 'string');
});

test('Registration rejects a duplicate username', async t =>
{
    const { url, db } = await start_test_server(t);

    assert.equal((await register(url)).status, 201);

    const response = await register(url);

    assert.equal(response.status, 409);

    assert.deepEqual(await response.json(), {
        error: 'That username is already taken.'
    });

    const result = db.prepare(`
        SELECT COUNT(*) AS count
        FROM users
    `).get();

    assert.equal(result.count, 1);
});

test('A registered user can sign in', async t =>
{
    const { url, jwt_secret } = await start_test_server(t);

    const registration = await register(url);

    assert.equal(registration.status, 201);

    const account = await registration.json();
    const response = await login(url);

    assert.equal(response.status, 200);

    const body = await response.json();

    assert.deepEqual(body.user, account.user);

    assert.deepEqual(
        Object.keys(body).sort(),
        ['token', 'user']
    );

    const payload = jwt.verify(body.token, jwt_secret, {
        algorithms: ['HS256']
    });

    assert.equal(payload.sub, String(account.user.id));
});

test('Sign-in rejects incorrect credentials', async t =>
{
    const { url } = await start_test_server(t);

    assert.equal((await register(url)).status, 201);

    const invalid_credentials = [
        {
            ...credentials,
            password: 'incorrect-password'
        },
        {
            ...credentials,
            username: 'nonexistent'
        }
    ];

    for (const input of invalid_credentials)
    {
        const response = await login(url, input);

        assert.equal(response.status, 401);

        assert.deepEqual(await response.json(), {
            error: 'Incorrect username or password.'
        });
    }
});

test('Authentication rejects missing invalid and expired tokens', async t =>
{
    const { url, jwt_secret } = await start_test_server(t);

    const registration = await register(url);

    assert.equal(registration.status, 201);

    const account = await registration.json();

    const expired_token = jwt.sign({}, jwt_secret, {
        algorithm: 'HS256',
        subject: String(account.user.id),
        expiresIn: -1
    });

    const nonexistent_user = jwt.sign({}, jwt_secret, {
        algorithm: 'HS256',
        subject: '999',
        expiresIn: '1h'
    });

    const tampered_token = account.token.replace(
        /\.[^.]+$/,
        '.invalid-signature'
    );

    const invalid_headers = [
        {},
        { Authorization: 'Bearer invalid-token' },
        { Authorization: `Bearer ${expired_token}` },
        { Authorization: `Bearer ${tampered_token}` },
        { Authorization: `Bearer ${nonexistent_user}` }
    ];

    for (const headers of invalid_headers)
    {
        const response = await fetch(`${url}/api/pets`, {
            headers
        });

        assert.equal(response.status, 401);

        assert.equal(
            typeof (await response.json()).error,
            'string'
        );
    }

    // Authentication succeeds, but the route is not implemented yet.
    const valid = await fetch(`${url}/api/pets`, {
        headers: {
            Authorization: `Bearer ${account.token}`
        }
    });

    assert.equal(valid.status, 404);
});

test('Photo retrieval does not require authentication', async t =>
{
    const { url } = await start_test_server(t);

    const response = await fetch(
        `${url}/uploads/nonexistent.jpg`
    );

    // The upload-serving endpoint is not implemented yet.
    // Authentication must nevertheless allow the request.
    assert.equal(response.status, 404);
});
