import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { STATUS_CODES } from 'node:http';

import { create_app } from '../src/app.js';

/**
 * Starts an isolated application on an available local port.
 */
async function start_test_server(t, app)
{
    const server = app.listen(0, '127.0.0.1');

    t.after(() => new Promise((resolve, reject) =>
    {
        server.close(error =>
        {
            if (error)
            {
                reject(error);
            }
            else
            {
                resolve();
            }
        });
    }));

    await once(server, 'listening');

    const { port } = server.address();

    return `http://127.0.0.1:${port}`;
}

test('Unknown routes return a standardized JSON error', async t =>
{
    const app = create_app();
    const url = await start_test_server(t, app);

    const response = await fetch(`${url}/nonexistent`);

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
    const app = create_app();

    app.use(ctx =>
    {
        ctx.throw(400, 'Invalid input.');
    });

    const url = await start_test_server(t, app);
    const response = await fetch(url);

    assert.equal(response.status, 400);

    assert.deepEqual(await response.json(), {
        error: 'Invalid input.'
    });
});
