import Koa from 'koa';
import Router from '@koa/router';

import { error_handler } from './middleware/errors.js';

/**
 * Constructs the application independently of the HTTP listener.
 */
export function create_app()
{
    const app = new Koa();
    const router = new Router();

    app.use(error_handler);

    app.use(router.routes());
    app.use(router.allowedMethods());

    return app;
}
