import { randomBytes } from 'node:crypto';
import {
    mkdirSync,
    readFileSync,
    writeFileSync
} from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const default_secret_path = fileURLToPath(
    new URL('../data/jwt-secret', import.meta.url)
);

/**
 * Loads a persistent JWT signing secret.
 *
 * An explicitly configured environment variable takes priority.
 * Otherwise, a random secret is generated on the first startup.
 */
export function load_jwt_secret({
    path = default_secret_path,
    env = process.env
} = {})
{
    if (env.JWT_SECRET !== undefined)
    {
        if (Buffer.byteLength(env.JWT_SECRET) < 32)
        {
            throw new Error(
                'JWT_SECRET must be at least 32 bytes.'
            );
        }

        return env.JWT_SECRET;
    }

    mkdirSync(dirname(path), {
        recursive: true,
        mode: 0o700
    });

    try
    {
        const secret = readFileSync(path, 'utf8').trim();

        if (!/^[a-f0-9]{64}$/.test(secret))
        {
            throw new Error('Invalid stored JWT secret.');
        }

        return secret;
    }
    catch (error)
    {
        if (error.code !== 'ENOENT')
        {
            throw error;
        }
    }

    const secret = randomBytes(32).toString('hex');

    writeFileSync(path, secret, {
        mode: 0o600,
        flag: 'wx'
    });

    return secret;
}
