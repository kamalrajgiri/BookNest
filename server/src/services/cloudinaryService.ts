import { Readable } from 'node:stream';
import type { UploadApiResponse } from 'cloudinary';
import cloudinary from '../config/cloudinary.js';

export function uploadBookCoverImage(
  buffer: Buffer
): Promise<UploadApiResponse> {
  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder: 'booknest/book-covers',
        resource_type: 'image',
        transformation: [
          {
            width: 1000,
            height: 1400,
            crop: 'limit',
          },
        ],
      },
      (error, result) => {
        if (error) {
          reject(error);
          return;
        }

        if (!result) {
          reject(new Error('Cloudinary returned no upload result.'));
          return;
        }

        resolve(result);
      }
    );

    Readable.from([buffer]).pipe(uploadStream);
  });
}

export async function deleteBookCoverImage(
  publicId: string
): Promise<void> {
  const result = await cloudinary.uploader.destroy(publicId, {
    resource_type: 'image',
    invalidate: true,
  });

  if (result.result !== 'ok' && result.result !== 'not found') {
    throw new Error('Failed to delete the Cloudinary image.');
  }
}
