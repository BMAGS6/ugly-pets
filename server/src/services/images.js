import sharp from 'sharp';

export const max_photo_size = 5 * 1024 * 1024;

const max_image_pixels = 64_000_000;

const png_signature = Buffer.from([
    0x89, 0x50, 0x4E, 0x47,
    0x0D, 0x0A, 0x1A, 0x0A
]);

/**
 * Identifies a supported image format from its binary signature.
 */
function identify_image(buffer)
{
    if (buffer.length >= png_signature.length &&
        buffer.subarray(0, png_signature.length).equals(png_signature))
    {
        return 'png';
    }

    if (buffer.length >= 3 &&
        buffer[0] === 0xFF &&
        buffer[1] === 0xD8 &&
        buffer[2] === 0xFF)
    {
        return 'jpeg';
    }

    return null;
}

/**
 * Validates the contents and size of an uploaded image.
 *
 * Returns the canonical file extension on success,
 * or null if the image is invalid.
 */
export async function validate_image(buffer)
{
    if (!Buffer.isBuffer(buffer) ||
        buffer.length === 0 ||
        buffer.length > max_photo_size)
    {
        return null;
    }

    const format = identify_image(buffer);

    if (!format)
    {
        return null;
    }

    try
    {
        const image = sharp(buffer, {
            failOn: 'warning',
            limitInputPixels: max_image_pixels
        });

        const metadata = await image.metadata();

        if (metadata.format !== format ||
            !metadata.width ||
            !metadata.height)
        {
            return null;
        }

        // Decode the image rather than trusting its header alone.
        await image.stats();

        return format === 'jpeg' ? 'jpg' : 'png';
    }
    catch
    {
        return null;
    }
}
