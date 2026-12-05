import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { crc32 } from 'node:zlib';

import sharp from 'sharp';

import {
    start_test_server
} from '../test-support/http.js';

import {
    issue_token
} from '../src/services/tokens.js';

import {
    max_photo_size
} from '../src/services/images.js';

function auth_headers(db, jwt_secret)
{
    const user = db.prepare(`
        INSERT INTO users (username, password_hash)
        VALUES (?, ?)
        RETURNING id
    `).get('testuser', 'test-password-hash');

    return {
        Authorization: `Bearer ${issue_token(user.id, jwt_secret)}`
    };
}

/**
 * Generates a small, valid PNG image.
 */
function create_png()
{
    return sharp({
        create: {
            width: 8,
            height: 8,
            channels: 3,
            background: '#778899'
        }
    }).png().toBuffer();
}

/**
 * Expands a PNG to an exact size using a valid private
 * ancillary chunk inserted before the IEND chunk.
 */
function resize_png_file(png, size)
{
    const data_size = size - png.length - 12;

    assert.ok(data_size >= 0);

    const type = Buffer.from('raNd');
    const data = Buffer.alloc(data_size);
    const chunk = Buffer.alloc(data_size + 12);

    chunk.writeUInt32BE(data_size, 0);

    type.copy(chunk, 4);
    data.copy(chunk, 8);

    chunk.writeUInt32BE(
        crc32(Buffer.concat([type, data])),
        data_size + 8
    );

    const result = Buffer.concat([
        png.subarray(0, png.length - 12),
        chunk,
        png.subarray(png.length - 12)
    ]);

    assert.equal(result.length, size);

    return result;
}

function send_photo(url, headers, image)
{
    const form = new FormData();

    form.append('name', 'Boundary Test');

    form.append(
        'photo',
        new Blob([image], { type: 'image/png' }),
        'test.png'
    );

    return fetch(`${url}/api/pets`, {
        method: 'POST',
        headers,
        body: form
    });
}

test('Photo size limit is inclusive', async t =>
{
    const { url, db, jwt_secret, uploads_dir } =
        await start_test_server(t);

    const headers = auth_headers(db, jwt_secret);
    const png = await create_png();

    for (const size of [
        max_photo_size - 1,
        max_photo_size,
        max_photo_size + 1
    ])
    {
        const image = resize_png_file(png, size);

        const response = await send_photo(
            url,
            headers,
            image
        );

        assert.equal(
            response.status,
            size <= max_photo_size ? 201 : 400,
            `Unexpected response for ${size} bytes`
        );

        await response.json();
    }

    assert.equal(readdirSync(uploads_dir).length, 2);
});

test('Multipart requests without a boundary are rejected', async t =>
{
    const { url, db, jwt_secret, uploads_dir } =
        await start_test_server(t);

    const headers = auth_headers(db, jwt_secret);

    const response = await fetch(`${url}/api/pets`, {
        method: 'POST',
        headers: {
            ...headers,
            'Content-Type': 'multipart/form-data'
        },
        body: 'Malformed multipart request'
    });

    assert.equal(response.status, 400);

    assert.equal(
        typeof (await response.json()).error,
        'string'
    );

    assert.equal(readdirSync(uploads_dir).length, 0);
});

test('Uploading multiple photographs is rejected', async t =>
{
    const { url, db, jwt_secret, uploads_dir } =
        await start_test_server(t);

    const headers = auth_headers(db, jwt_secret);
    const png = await create_png();
    const form = new FormData();

    form.append('name', 'Multiple Photos');

    for (let i = 0; i < 2; i++)
    {
        form.append(
            'photo',
            new Blob([png], { type: 'image/png' }),
            `photo-${i}.png`
        );
    }

    const response = await fetch(`${url}/api/pets`, {
        method: 'POST',
        headers,
        body: form
    });

    assert.equal(response.status, 400);

    assert.equal(
        typeof (await response.json()).error,
        'string'
    );

    assert.equal(readdirSync(uploads_dir).length, 0);
});
