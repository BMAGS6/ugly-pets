import { randomUUID } from 'node:crypto';
import {
    mkdir,
    open,
    readFile,
    unlink
} from 'node:fs/promises';
import { join } from 'node:path';

import {
    get_pet,
    insert_pet,
    list_pets
} from '../db/pets.js';

import {
    max_photo_size,
    validate_image
} from '../services/images.js';

import {
    parse_photo_upload
} from '../middleware/uploads.js';

const filename_pattern =
    /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.(jpg|png)$/;

/**
 * Determines whether a pet name satisfies the requirements.
 */
function valid_name(name)
{
    return typeof name === 'string' &&
           [...name].length >= 1 &&
           [...name].length <= 40 &&
           name.trim().length > 0 &&
           !name.includes('\0');
}

/**
 * Returns the complete pet feed.
 */
function feed(ctx)
{
    ctx.body = {
        items: list_pets(ctx.db)
    };
}

/**
 * Creates a pet and stores its validated photograph.
 */
async function create_pet(ctx, uploads_dir)
{
    const name = ctx.request.body?.name;
    const photo = ctx.request.file;

    if (!valid_name(name))
    {
        ctx.throw(400, 'Pet name must contain 1 to 40 characters.');
    }

    if (!photo)
    {
        ctx.throw(400, 'A photo is required.');
    }

    if (photo.size > max_photo_size)
    {
        ctx.throw(400, 'Photo must not exceed 5 MB.');
    }

    const extension = await validate_image(photo.buffer);

    if (!extension)
    {
        ctx.throw(400, 'Photo must be a valid JPEG or PNG image.');
    }

    const filename = `${randomUUID()}.${extension}`;
    const path = join(uploads_dir, filename);

    await mkdir(uploads_dir, { recursive: true });

    let created = false;
    let pet_id;

    try
    {
        // Exclusive creation prevents accidental overwriting.
        const file = await open(path, 'wx', 0o600);

        created = true;

        try
        {
            await file.writeFile(photo.buffer);
        }
        finally
        {
            await file.close();
        }

        pet_id = insert_pet(
            ctx.db,
            ctx.state.user.id,
            name,
            filename
        );
    }
    catch (error)
    {
        // SQLite transactions cannot roll back filesystem changes.
        // Remove the newly created file if the operation fails.
        if (created)
        {
            try
            {
                await unlink(path);
            }
            catch (cleanup_error)
            {
                if (cleanup_error.code !== 'ENOENT')
                {
                    ctx.app.emit('error', cleanup_error, ctx);
                }
            }
        }

        throw error;
    }

    ctx.status = 201;
    ctx.body = get_pet(ctx.db, pet_id);
}

/**
 * Serves an uploaded photograph without requiring authentication.
 */
async function serve_photo(ctx, uploads_dir)
{
    const filename = ctx.params.filename;

    if (!filename_pattern.test(filename))
    {
        ctx.throw(404, 'Photo not found.');
    }

    // Serve only photographs referenced by existing pet records.
    const pet = ctx.db.prepare(`
        SELECT id
        FROM pets
        WHERE image_path = ?
    `).get(filename);

    if (!pet)
    {
        ctx.throw(404, 'Photo not found.');
    }

    let image;

    try
    {
        image = await readFile(join(uploads_dir, filename));
    }
    catch (error)
    {
        if (error.code === 'ENOENT' || error.code === 'EISDIR')
        {
            ctx.throw(404, 'Photo not found.');
        }

        throw error;
    }

    ctx.type = filename.endsWith('.png')
        ? 'image/png'
        : 'image/jpeg';

    ctx.set('X-Content-Type-Options', 'nosniff');

    ctx.body = image;
}

/**
 * Registers pet management and photograph retrieval endpoints.
 */
export function register_pet_routes(router, uploads_dir)
{
    router.get('/api/pets', feed);

    router.post(
        '/api/pets',
        parse_photo_upload,
        ctx => create_pet(ctx, uploads_dir)
    );

    router.get(
        '/uploads/:filename',
        ctx => serve_photo(ctx, uploads_dir)
    );
}
