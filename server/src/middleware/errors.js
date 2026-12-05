import { STATUS_CODES } from 'node:http';

/**
 * Converts HTTP errors into the standardized API error format.
 */
export async function error_handler(ctx, next)
{
    try
    {
        await next();

        const status = ctx.status;

        if (status >= 400 &&
            typeof ctx.body?.error !== 'string')
        {
            // Explicitly preserve the status before assigning a body.
            // Otherwise, Koa may automatically change it to HTTP 200.
            ctx.status = status;

            ctx.body = {
                error: STATUS_CODES[status] ?? 'Request failed.'
            };
        }
    }
    catch (error)
    {
        const status = error.status ?? error.statusCode;

        ctx.status =
            Number.isInteger(status) &&
            status >= 400 &&
            status <= 599
                ? status
                : 500;

        ctx.body = {
            error: ctx.status < 500 && error.expose
                ? error.message
                : STATUS_CODES[ctx.status] ?? 'Request failed.'
        };

        if (ctx.status >= 500)
        {
            ctx.app.emit('error', error, ctx);
        }
    }
}
