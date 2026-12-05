import { create_app } from './app.js';
import { open_database } from './db/database.js';
import { load_jwt_secret } from './config.js';

const host = process.env.HOST ?? '127.0.0.1';
const port = Number(process.env.PORT ?? 3000);

if (!Number.isInteger(port) || port < 1 || port > 65535)
{
    throw new Error('PORT must be an integer between 1 and 65535.');
}

const jwt_secret = load_jwt_secret();
const db = open_database();

const app = create_app({
    db,
    jwt_secret
});

const server = app.listen(port, host, () =>
{
    console.log(`Ugly Pets API listening on http://${host}:${port}`);
});

server.once('close', () =>
{
    db.close();

    console.log('Database connection closed.');
});

// Gracefully stop accepting requests before closing the database.
function shutdown()
{
    console.log('\nShutting down Ugly Pets API...');

    server.close();
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
