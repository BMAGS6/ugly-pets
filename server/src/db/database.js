import * as sqlite from 'node:sqlite';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

// Support both current and older Node.js SQLite interfaces.
const Database = sqlite.Database ?? sqlite.DatabaseSync;

const default_database_path = fileURLToPath(
    new URL('../../data/ugly-pets.sqlite', import.meta.url)
);

const schema_path = new URL('./schema.sql', import.meta.url);

/**
 * Opens a SQLite database and initializes its schema.
 *
 * Passing ":memory:" creates a temporary in-memory database,
 * which is particularly useful for automated testing.
 *
 * The caller is responsible for closing the returned connection.
 */
export function open_database(path = default_database_path)
{
    if (path !== ':memory:')
    {
        mkdirSync(dirname(path), { recursive: true });
    }

    const db = new Database(path, {
        enableForeignKeyConstraints: true
    });

    try
    {
        const schema = readFileSync(schema_path, 'utf8');

        db.exec(schema);

        return db;
    }
    catch (error)
    {
        db.close();

        throw error;
    }
}
