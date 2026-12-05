import Koa from 'koa';
import Router from '@koa/router';

import { error_handler } from './middleware/errors.js';
import { authentication } from './middleware/auth.js';
import { register_auth_routes } from './routes/auth.js';

/**
 * Constructs the application independently of the HTTP listener.
 */
export function create_app({ db, jwt_secret })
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

    app.use(error_handler);
    app.use(authentication(jwt_secret));

    app.use(router.routes());
    app.use(router.allowedMethods());

    return app;
}
