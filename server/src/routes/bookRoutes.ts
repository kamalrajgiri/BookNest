import { Router } from 'express';

import {
    getBooks,
    getBookById,
    createBook,
    updateBook,
    deleteBook,
    uploadBookCover,
    removeBookCover,
} from '../controllers/bookController.js';

import { authenticate } from '../middleware/authenticate.js';
import { authorizeRole } from '../middleware/authorizeRole.js';
import { uploadBookCover as uploadBookCoverMiddleware } from '../middleware/uploadBookCover.js';

const router = Router();

// Public book routes
router.get('/', getBooks);
router.get('/:id', getBookById);

// Admin-only book routes
router.post(
    '/',
    authenticate,
    authorizeRole('admin'),
    createBook
);

router.patch(
    '/:id',
    authenticate,
    authorizeRole('admin'),
    updateBook
);

router.delete(
    '/:id',
    authenticate,
    authorizeRole('admin'),
    deleteBook
);

// Admin-only cover image routes
router.post(
    '/:id/cover',
    authenticate,
    authorizeRole('admin'),
    uploadBookCoverMiddleware,
    uploadBookCover
);

router.delete(
    '/:id/cover',
    authenticate,
    authorizeRole('admin'),
    removeBookCover
);

export default router;
