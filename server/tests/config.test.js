import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { load_jwt_secret } from '../src/config.js';

test('JWT signing secrets persist across repeated initialization', t =>
{
    const directory = mkdtempSync(
        join(tmpdir(), 'ugly-pets-secret-')
    );

    t.after(() =>
    {
        rmSync(directory, {
            recursive: true,
            force: true
        });
    });

    const path = join(directory, 'jwt-secret');

    const first = load_jwt_secret({
        path,
        env: {}
    });

    const second = load_jwt_secret({
        path,
        env: {}
    });

    assert.match(first, /^[a-f0-9]{64}$/);
    assert.equal(first, second);

    assert.throws(
        () => load_jwt_secret({
            path,
            env: { JWT_SECRET: 'too-short' }
        }),
        /at least 32 bytes/
    );
});
