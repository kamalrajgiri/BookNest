import multer from 'multer';
import type { Request, Response, NextFunction } from 'express';

const allowedMimeTypes = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

const upload = multer({
  storage: multer.memoryStorage(),

  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 1,
  },

  fileFilter: (_req, file, callback) => {
    if (!allowedMimeTypes.has(file.mimetype)) {
      callback(new Error('Only JPEG, PNG, and WebP images are allowed.'));
      return;
    }

    callback(null, true);
  },
});

export function uploadBookCover(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  upload.single('cover')(req, res, (error: unknown) => {
    if (error instanceof multer.MulterError) {
      if (error.code === 'LIMIT_FILE_SIZE') {
        res.status(413).json({
          message: 'Cover image must not exceed 5 MB.',
        });
        return;
      }

      res.status(400).json({
        message: 'Invalid image upload.',
      });
      return;
    }

    if (error) {
      res.status(400).json({
        message:
          error instanceof Error
            ? error.message
            : 'Image upload failed.',
      });
      return;
    }

    if (!req.file) {
      res.status(400).json({
        message: 'Please select a cover image.',
      });
      return;
    }

    next();
  });
}
