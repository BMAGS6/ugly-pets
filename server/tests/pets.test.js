import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    readFileSync,
    readdirSync,
    unlinkSync
} from 'node:fs';
import { join } from 'node:path';

import sharp from 'sharp';

import {
    start_test_server,
    post_json
} from '../test-support/http.js';

import {
    max_photo_size
} from '../src/services/images.js';

/**
 * Creates a real image fixture without external files.
 */
function create_image(format = 'png')
{
    return sharp({
        create: {
            width: 8,
            height: 8,
            channels: 3,
            background: '#778899'
        }
    }).toFormat(format).toBuffer();
}

/**
 * Registers an account and returns its authentication data.
 */
async function create_account(url, username = 'testuser')
{
    const response = await post_json(url, '/api/auth/register', {
        username,
        password: 'example-password'
    });

    assert.equal(response.status, 201);

    return response.json();
}

/**
 * Sends a multipart pet upload request.
 */
function upload_pet(
    url,
    token,
    name,
    image,
    filename = 'test.png',
    mime_type = 'image/png'
)
{
    const form = new FormData();

    if (name !== undefined)
    {
        form.append('name', name);
    }

    if (image !== undefined)
    {
        form.append(
            'photo',
            new Blob([image], { type: mime_type }),
            filename
        );
    }

    const headers = token
        ? { Authorization: `Bearer ${token}` }
        : {};

    return fetch(`${url}/api/pets`, {
        method: 'POST',
        headers,
        body: form
    });
}

test('Authenticated users can upload valid JPEG and PNG photos', async t =>
{
    const { url, db, uploads_dir } = await start_test_server(t);
    const account = await create_account(url);

    for (const format of ['png', 'jpeg'])
    {
        const image = await create_image(format);

        // Intentionally provide a misleading original filename.
        const response = await upload_pet(
            url,
            account.token,
            'Test Pet',
            image,
            'untrusted-name.txt',
            `image/${format}`
        );

        assert.equal(response.status, 201);

        const pet = await response.json();

        assert.deepEqual(
            Object.keys(pet).sort(),
            [
                'createdAt',
                'id',
                'imageUrl',
                'name',
                'owner',
                'voteCount'
            ]
        );

        assert.equal(pet.name, 'Test Pet');
        assert.deepEqual(pet.owner, account.user);
        assert.equal(pet.voteCount, 0);

        assert.ok(Number.isInteger(pet.id));
        assert.ok(!Number.isNaN(Date.parse(pet.createdAt)));

        const extension = format === 'jpeg' ? 'jpg' : 'png';

        assert.ok(pet.imageUrl.endsWith(`.${extension}`));

        const row = db.prepare(`
            SELECT image_path
            FROM pets
            WHERE id = ?
        `).get(pet.id);

        assert.equal(
            pet.imageUrl,
            `/uploads/${row.image_path}`
        );

        const stored_image = readFileSync(
            join(uploads_dir, row.image_path)
        );

        assert.deepEqual(stored_image, image);

        // Photo retrieval must work without a JWT.
        const photo = await fetch(`${url}${pet.imageUrl}`);

        assert.equal(photo.status, 200);
        assert.equal(
            photo.headers.get('content-type'),
            `image/${format}`
        );

        assert.deepEqual(
            Buffer.from(await photo.arrayBuffer()),
            image
        );
    }

    assert.equal(readdirSync(uploads_dir).length, 2);
});

test('The pet feed returns newest pets first with vote counts', async t =>
{
    const { url, db } = await start_test_server(t);
    const account = await create_account(url);
    const image = await create_image();

    const first_response = await upload_pet(
        url,
        account.token,
        'First Pet',
        image
    );

    assert.equal(first_response.status, 201);

    const first = await first_response.json();

    const second_response = await upload_pet(
        url,
        account.token,
        'Second Pet',
        image
    );

    assert.equal(second_response.status, 201);

    const second = await second_response.json();

    // Set deterministic timestamps for chronological testing.
    const update_time = db.prepare(`
        UPDATE pets
        SET created_at = ?
        WHERE id = ?
    `);

    update_time.run('2026-01-01T00:00:00.000Z', first.id);
    update_time.run('2026-01-02T00:00:00.000Z', second.id);

    // Voting routes are not implemented yet, so seed a vote
    // directly to verify the feed's computed vote count.
    db.prepare(`
        INSERT INTO votes (user_id, pet_id)
        VALUES (?, ?)
    `).run(account.user.id, first.id);

    const response = await fetch(`${url}/api/pets`, {
        headers: {
            Authorization: `Bearer ${account.token}`
        }
    });

    assert.equal(response.status, 200);

    const { items } = await response.json();

    assert.equal(items.length, 2);
    assert.equal(items[0].id, second.id);
    assert.equal(items[1].id, first.id);
    assert.equal(items[0].voteCount, 0);
    assert.equal(items[1].voteCount, 1);
});

test('Pet uploads reject invalid names and missing photos', async t =>
{
    const { url, db, uploads_dir } = await start_test_server(t);
    const account = await create_account(url);
    const image = await create_image();

    const invalid_names = [
        undefined,
        '',
        '   ',
        'a'.repeat(41)
    ];

    for (const name of invalid_names)
    {
        const response = await upload_pet(
            url,
            account.token,
            name,
            image
        );

        assert.equal(response.status, 400);
        assert.equal(typeof (await response.json()).error, 'string');
    }

    const missing = await upload_pet(
        url,
        account.token,
        'Test Pet',
        undefined
    );

    assert.equal(missing.status, 400);

    const row = db.prepare(`
        SELECT COUNT(*) AS count FROM pets
    `).get();

    assert.equal(row.count, 0);
    assert.equal(readdirSync(uploads_dir).length, 0);
});

test('Pet uploads reject unsupported and corrupted images', async t =>
{
    const { url, db, uploads_dir } = await start_test_server(t);
    const account = await create_account(url);

    const invalid_images = [
        Buffer.from('This is not a photograph.'),
        Buffer.from([
            0x89, 0x50, 0x4E, 0x47,
            0x0D, 0x0A, 0x1A, 0x0A
        ]),
        Buffer.alloc(0),
        await create_image('webp')
    ];

    for (const image of invalid_images)
    {
        const response = await upload_pet(
            url,
            account.token,
            'Invalid Photo',
            image
        );

        assert.equal(response.status, 400);
        assert.equal(typeof (await response.json()).error, 'string');
    }

    const row = db.prepare(`
        SELECT COUNT(*) AS count FROM pets
    `).get();

    assert.equal(row.count, 0);
    assert.equal(readdirSync(uploads_dir).length, 0);
});

test('Pet uploads reject files exceeding the size limit', async t =>
{
    const { url, uploads_dir } = await start_test_server(t);
    const account = await create_account(url);

    const response = await upload_pet(
        url,
        account.token,
        'Oversized Photo',
        Buffer.alloc(max_photo_size + 1)
    );

    assert.equal(response.status, 400);
    assert.equal(typeof (await response.json()).error, 'string');
    assert.equal(readdirSync(uploads_dir).length, 0);
});

test('Pet uploads reject non-multipart and unauthenticated requests', async t =>
{
    const { url, uploads_dir } = await start_test_server(t);
    const account = await create_account(url);
    const image = await create_image();

    const unauthorized = await upload_pet(
        url,
        null,
        'Test Pet',
        image
    );

    assert.equal(unauthorized.status, 401);

    const invalid = await fetch(`${url}/api/pets`, {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${account.token}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({ name: 'Test Pet' })
    });

    assert.equal(invalid.status, 400);
    assert.equal(readdirSync(uploads_dir).length, 0);
});

test('Missing photographs return a standardized 404 response', async t =>
{
    const { url, uploads_dir } = await start_test_server(t);
    const account = await create_account(url);
    const image = await create_image();

    const response = await upload_pet(
        url,
        account.token,
        'Test Pet',
        image
    );

    assert.equal(response.status, 201);

    const pet = await response.json();
    const filename = pet.imageUrl.split('/').pop();

    // Simulate accidental deletion of an uploaded photograph.
    unlinkSync(join(uploads_dir, filename));

    const missing = await fetch(`${url}${pet.imageUrl}`);

    assert.equal(missing.status, 404);

    assert.deepEqual(await missing.json(), {
        error: 'Photo not found.'
    });
});

test('A failed database insertion removes the newly uploaded file', async t =>
{
    const { url, db, uploads_dir } = await start_test_server(
        t,
        app =>
        {
            // Suppress the expected internal error in this test.
            app.silent = true;
        }
    );

    const account = await create_account(url);
    const image = await create_image();

    // Simulate a database insertion failure.
    db.exec(`
        CREATE TRIGGER reject_pet
        BEFORE INSERT ON pets
        BEGIN
            SELECT RAISE(ABORT, 'Simulated database failure');
        END;
    `);

    const response = await upload_pet(
        url,
        account.token,
        'Test Pet',
        image
    );

    assert.equal(response.status, 500);

    assert.deepEqual(await response.json(), {
        error: 'Internal Server Error'
    });

    assert.equal(readdirSync(uploads_dir).length, 0);

    const row = db.prepare(`
        SELECT COUNT(*) AS count FROM pets
    `).get();

    assert.equal(row.count, 0);
});
