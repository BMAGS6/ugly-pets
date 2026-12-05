import argon2 from 'argon2';
import { bodyParser } from '@koa/bodyparser';

import { issue_token } from '../services/tokens.js';

const parse_json = bodyParser({
    enableTypes: ['json'],
    jsonLimit: '16kb',

    onError(error, ctx)
    {
        ctx.throw(400, 'Invalid JSON request body.');
    }
});

/**
 * Checks whether a username satisfies the account requirements.
 */
function valid_username(username)
{
    return typeof username === 'string' &&
           [...username].length >= 3 &&
           [...username].length <= 20 &&
           !username.includes('\0');
}

/**
 * Checks whether a password satisfies the account requirements.
 */
function valid_password(password)
{
    return typeof password === 'string' &&
           [...password].length >= 8;
}

/**
 * Creates the standardized authentication response.
 */
function auth_response(user, secret)
{
    return {
        token: issue_token(user.id, secret),
        user: {
            id: user.id,
            username: user.username
        }
    };
}

/**
 * Registers a new user.
 */
async function register(ctx, secret)
{
    const { username, password } = ctx.request.body ?? {};

    if (!valid_username(username))
    {
        ctx.throw(400, 'Username must contain 3 to 20 characters.');
    }

    if (!valid_password(password))
    {
        ctx.throw(400, 'Password must contain at least 8 characters.');
    }

    const password_hash = await argon2.hash(password, {
        type: argon2.argon2id
    });

    const user = ctx.db.prepare(`
        INSERT INTO users (username, password_hash)
        VALUES (?, ?)
        ON CONFLICT(username) DO NOTHING
        RETURNING id, username
    `).get(username, password_hash);

    if (!user)
    {
        ctx.throw(409, 'That username is already taken.');
    }

    ctx.status = 201;
    ctx.body = auth_response(user, secret);
}

/**
 * Authenticates an existing user.
 */
async function login(ctx, secret)
{
    const { username, password } = ctx.request.body ?? {};

    if (!valid_username(username) || !valid_password(password))
    {
        ctx.throw(401, 'Incorrect username or password.');
    }

    const user = ctx.db.prepare(`
        SELECT id, username, password_hash
        FROM users
        WHERE username = ?
    `).get(username);

    if (!user ||
        !await argon2.verify(user.password_hash, password))
    {
        ctx.throw(401, 'Incorrect username or password.');
    }

    ctx.status = 200;
    ctx.body = auth_response(user, secret);
}

/**
 * Registers the public authentication endpoints.
 */
export function register_auth_routes(router, secret)
{
    router.post(
        '/api/auth/register',
        parse_json,
        ctx => register(ctx, secret)
    );

    router.post(
        '/api/auth/login',
        parse_json,
        ctx => login(ctx, secret)
    );
}
