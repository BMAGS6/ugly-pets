import { verify_token } from '../services/tokens.js';

/**
 * Identifies the endpoints that do not require authentication.
 */
function is_public_request(ctx)
{
    if (ctx.method === 'POST')
    {
        return ctx.path === '/api/auth/register' ||
               ctx.path === '/api/auth/login';
    }

    if (ctx.method === 'GET' || ctx.method === 'HEAD')
    {
        return /^\/uploads\/[^/]+$/.test(ctx.path);
    }

    return false;
}

/**
 * Protects all requests except explicitly public endpoints.
 */
export function authentication(secret)
{
    return async function authenticate(ctx, next)
    {
        if (is_public_request(ctx))
        {
            await next();

            return;
        }

        const authorization = ctx.get('Authorization');
        const match = /^Bearer ([^\s]+)$/i.exec(authorization);

        if (!match)
        {
            ctx.throw(401, 'Please sign in.');
        }

        let user_id;

        try
        {
            user_id = verify_token(match[1], secret);
        }
        catch
        {
            ctx.throw(401, 'Invalid or expired authentication token.');
        }

        const user = ctx.db.prepare(`
            SELECT id, username
            FROM users
            WHERE id = ?
        `).get(user_id);

        if (!user)
        {
            ctx.throw(401, 'Authentication required.');
        }

        ctx.state.user = {
            id: user.id,
            username: user.username
        };

        await next();
    };
}
