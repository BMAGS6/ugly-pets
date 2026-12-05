import koa_multer from '@koa/multer';
import multer from 'multer';

import { max_photo_size } from '../services/images.js';

const upload = koa_multer({
    storage: multer.memoryStorage(),

    limits: {
        // Allow an exact-limit file through the parser.
        // The image validator enforces the inclusive limit.
        fileSize: max_photo_size + 1,
        files: 1,
        fields: 1,
        fieldSize: 1024,
        fieldNameSize: 100
    }
});

const parse_single_photo = upload.single('photo');

/**
 * Parses a multipart request containing one name and one photo.
 */
export async function parse_photo_upload(ctx, next)
{
    if (!ctx.is('multipart/form-data'))
    {
        ctx.throw(400, 'Expected a multipart photo upload.');
    }

    try
    {
        // Parse only the request here. Route handler errors must
        // not be mistaken for malformed multipart requests.
        await parse_single_photo(ctx, async () => {});
    }
    catch (error)
    {
        if (error.code === 'LIMIT_FILE_SIZE')
        {
            ctx.throw(400, 'Photo must not exceed 5 MB.');
        }

        ctx.throw(400, 'Invalid photo upload.');
    }

    await next();
}
