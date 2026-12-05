import Koa from 'koa';
import Router from '@koa/router';
import { fileURLToPath } from 'node:url';

import { error_handler } from './middleware/errors.js';
import { authentication } from './middleware/auth.js';

import { register_auth_routes } from './routes/auth.js';
import { register_pet_routes } from './routes/pets.js';
import { register_voting_routes } from './routes/voting.js';

const default_uploads_dir = fileURLToPath(
    new URL('../uploads/', import.meta.url)
);

/**
 * Constructs the application independently of the HTTP listener.
 */
export function create_app({
    db,
    jwt_secret,
    uploads_dir = default_uploads_dir
})
{
    if (!db ||
        typeof jwt_secret !== 'string' ||
        Buffer.byteLength(jwt_secret) < 32)
    {
        throw new Error('Database and JWT secret are required.');
    }

    const app = new Koa();
    const router = new Router();

    app.context.db = db;

    register_auth_routes(router, jwt_secret);
    register_pet_routes(router, uploads_dir);
    register_voting_routes(router);

    app.use(error_handler);
    app.use(authentication(jwt_secret));

    app.use(router.routes());
    app.use(router.allowedMethods());

    return app;
}
