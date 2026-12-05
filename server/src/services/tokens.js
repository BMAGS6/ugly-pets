import jwt from 'jsonwebtoken';

const token_algorithm = 'HS256';
const token_lifetime = '7d';

/**
 * Creates a signed authentication token for a user.
 */
export function issue_token(user_id, secret)
{
    return jwt.sign({}, secret, {
        algorithm: token_algorithm,
        expiresIn: token_lifetime,
        subject: String(user_id)
    });
}

/**
 * Verifies a token and returns the authenticated user ID.
 */
export function verify_token(token, secret)
{
    const payload = jwt.verify(token, secret, {
        algorithms: [token_algorithm]
    });

    if (typeof payload !== 'object' ||
        typeof payload.sub !== 'string' ||
        !/^[1-9][0-9]*$/.test(payload.sub) ||
        !Number.isInteger(payload.exp))
    {
        throw new Error('Invalid token payload.');
    }

    const user_id = Number(payload.sub);

    if (!Number.isSafeInteger(user_id))
    {
        throw new Error('Invalid user ID.');
    }

    return user_id;
}
