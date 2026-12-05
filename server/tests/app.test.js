import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STATUS_CODES } from 'node:http';

import { start_test_server } from '../test-support/http.js';
import { issue_token } from '../src/services/tokens.js';

/**
 * Creates an authenticated test identity.
 */
function test_headers(db, jwt_secret)
{
    const user = db.prepare(`
        INSERT INTO users (username, password_hash)
        VALUES (?, ?)
        RETURNING id
    `).get('testuser', 'test-password-hash');

    return {
        Authorization: `Bearer ${issue_token(user.id, jwt_secret)}`
    };
}

test('Unknown routes return a standardized JSON error', async t =>
{
    const { url, db, jwt_secret } = await start_test_server(t);

    const response = await fetch(`${url}/nonexistent`, {
        headers: test_headers(db, jwt_secret)
    });

    assert.equal(response.status, 404);

    assert.match(
        response.headers.get('content-type'),
        /^application\/json/
    );

    assert.deepEqual(await response.json(), {
        error: STATUS_CODES[404]
    });
});

test('Validation errors return a user-facing message', async t =>
{
    const { url, db, jwt_secret } = await start_test_server(
        t,
        app =>
        {
            app.use(ctx =>
            {
                ctx.throw(400, 'Invalid input.');
            });
        }
    );

    const response = await fetch(url, {
        headers: test_headers(db, jwt_secret)
    });

    assert.equal(response.status, 400);

    assert.deepEqual(await response.json(), {
        error: 'Invalid input.'
    });
});
