import Koa from 'koa';
import Router from '@koa/router';

import { error_handler } from './middleware/errors.js';

/**
 * Constructs the application independently of the HTTP listener.
 *
 * An optional database connection is shared by request handlers.
 */
export function create_app({ db } = {})
{
    const app = new Koa();
    const router = new Router();

    app.context.db = db;

    app.use(error_handler);

    app.use(router.routes());
    app.use(router.allowedMethods());

    return app;
}
