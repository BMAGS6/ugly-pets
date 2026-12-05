import { create_app } from './app.js';

const host = process.env.HOST ?? '127.0.0.1';
const port = Number(process.env.PORT ?? 3000);

if (!Number.isInteger(port) || port < 1 || port > 65535)
{
    throw new Error('PORT must be an integer between 1 and 65535.');
}

const app = create_app();

app.listen(port, host, () =>
{
    console.log(`Ugly Pets API listening on http://${host}:${port}`);
});
