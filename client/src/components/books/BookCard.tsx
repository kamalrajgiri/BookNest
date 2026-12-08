import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Star, Heart } from 'lucide-react';

import {
  useGetWishlistQuery,
  useAddWishlistItemMutation,
  useRemoveWishlistItemMutation,
} from '../../services/wishlistApi';
import { useUI } from '../../context/ui-context';
import { useAppSelector } from '../../store/hooks';
import type { Book } from '../../types/book';
import BookCover from './BookCover';

interface BookCardProps {
  book: Book;
}

function BookCard({ book }: BookCardProps) {
  const isAvailable = book.stock > 0;

  const navigate = useNavigate();
  const { notify } = useUI();

  const [isWishlistPending, setIsWishlistPending] = useState(false);

  const { user, status: authStatus } = useAppSelector((state) => state.auth);

  const isAdmin = user?.role === 'admin';

  const { data: wishlist } = useGetWishlistQuery(undefined, {
    skip: authStatus !== 'authenticated' || isAdmin,
  });

  const [addWishlistItem] = useAddWishlistItemMutation();
  const [removeWishlistItem] = useRemoveWishlistItemMutation();

  const wishlistItems = wishlist?.WishlistItems ?? [];
  const wishlistItem = wishlistItems.find((item) => item.bookId === book.id);
  const isWishlisted = Boolean(wishlistItem);

  async function handleWishlistToggle() {
    if (isWishlistPending || isAdmin || authStatus === 'loading') return;

    // Preserve the requested action until the guest signs in.
    if (authStatus !== 'authenticated') {
      navigate('/login', {
        state: {
          pendingAction: 'wishlist',
          bookId: book.id,
          book,
          from: { pathname: `/books/${book.id}` },
        },
      });
      return;
    }

    setIsWishlistPending(true);

    try {
      if (wishlistItem) {
        await removeWishlistItem(wishlistItem.id).unwrap();
        notify.success('Book removed from your wishlist.');
      } else {
        await addWishlistItem({ bookId: book.id, book }).unwrap();
        notify.success('Book added to your wishlist.');
      }
    } catch (err) {
      notify.error(
        typeof err === 'string'
          ? err
          : err instanceof Error
            ? err.message
            : 'Unable to update your wishlist.'
      );
    } finally {
      setIsWishlistPending(false);
    }
  }

  return (
    <article className="book-card">
      <div className="book-card__cover-wrap">
        <Link
          to={`/books/${book.id}`}
          className="book-card__cover-link"
          aria-label={`View ${book.title}`}
        >
          <BookCover
            title={book.title}
            author={book.author}
            bookId={book.id}
            coverImageUrl={book.coverImageUrl}
          />
        </Link>

        {!isAdmin && (
          <button
            type="button"
            className={`book-card__wishlist-button ${isWishlisted ? 'is-active' : ''
              }`}
            aria-label={
              isWishlisted
                ? `Remove ${book.title} from wishlist`
                : `Add ${book.title} to wishlist`
            }
            aria-pressed={isWishlisted}
            disabled={isWishlistPending || authStatus === 'loading'}
            onClick={() => void handleWishlistToggle()}
          >
            <Heart
              size={19}
              fill={isWishlisted ? 'currentColor' : 'none'}
            />
          </button>
        )}
      </div>

      <div className="book-card__content">
        <p className="book-card__author">{book.author}</p>

        <h3 className="book-card__title">
          <Link to={`/books/${book.id}`}>
            {book.title}
          </Link>
        </h3>

        <div className="book-card__rating">
          <Star size={15} fill="currentColor" />
          <span>{Number(book.rating).toFixed(1)}</span>
        </div>

        <div className="book-card__bottom">
          <strong className="book-card__price">
            Rs. {Number(book.price).toFixed(2)}
          </strong>

          <span
            className={`stock-label ${isAvailable ? 'stock-label--available' : 'stock-label--unavailable'
              }`}
          >
            {isAvailable ? 'In stock' : 'Out of stock'}
          </span>
        </div>

        <Link
          to={`/books/${book.id}`}
          className="book-card__details"
        >
          View details <ArrowRight size={16} />
        </Link>
      </div>
    </article>
  );
}

export default BookCard;
