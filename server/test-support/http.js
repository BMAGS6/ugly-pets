import { once } from 'node:events';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { create_app } from '../src/app.js';
import { open_database } from '../src/db/database.js';

/**
 * Starts an isolated API instance for an integration test.
 */
export async function start_test_server(t, configure = () => {})
{
    const db = open_database(':memory:');
    const jwt_secret = randomBytes(32).toString('hex');

    const uploads_dir = mkdtempSync(
        join(tmpdir(), 'ugly-pets-uploads-')
    );

    const app = create_app({
        db,
        jwt_secret,
        uploads_dir
    });

    configure(app);

    const server = app.listen(0, '127.0.0.1');

    t.after(async () =>
    {
        try
        {
            await new Promise((resolve, reject) =>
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
            });
        }
        finally
        {
            db.close();

            rmSync(uploads_dir, {
                recursive: true,
                force: true
            });
        }
    });

    await once(server, 'listening');

    const { port } = server.address();

    return {
        app,
        db,
        jwt_secret,
        uploads_dir,
        url: `http://127.0.0.1:${port}`
    };
}

/**
 * Sends a JSON POST request to the test server.
 */
export function post_json(url, path, body)
{
    return fetch(`${url}${path}`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(body)
    });
}
