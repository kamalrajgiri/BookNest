
import { Link } from 'react-router-dom';
import { BookOpen, Heart, Trash2 } from 'lucide-react';

import {
  useGetWishlistQuery,
  useRemoveWishlistItemMutation,
  useClearWishlistMutation,
} from '../services/wishlistApi';
import { useUI } from '../context/ui-context';

function Wishlist() {
  const { confirm, notify } = useUI();

  const {
    data: wishlist,
    isLoading,
    isError,
    error,
    refetch,
  } = useGetWishlistQuery();

  const [removeWishlistItem, { isLoading: isRemoving }] =
    useRemoveWishlistItemMutation();
  const [clearWishlist, { isLoading: isClearing }] =
    useClearWishlistMutation();

  const items = wishlist?.WishlistItems ?? [];
  const isMutating = isRemoving || isClearing;

  const getErrorMessage = (err: unknown, fallback: string): string => {
    if (
      typeof err === 'object' &&
      err !== null &&
      'data' in err &&
      typeof err.data === 'object' &&
      err.data !== null &&
      'message' in err.data &&
      typeof err.data.message === 'string'
    ) {
      return err.data.message;
    }

    return err instanceof Error ? err.message : fallback;
  };

  async function handleRemove(itemId: number) {
    try {
      await removeWishlistItem(itemId).unwrap();
      notify.success('Book removed from your wishlist.');
    } catch (err) {
      notify.error(
        getErrorMessage(err, 'Unable to remove book from wishlist.')
      );
    }
  }

  async function handleClear() {
    if (isMutating || items.length === 0) return;

    const confirmed = await confirm({
      title: 'Clear your wishlist?',
      message:
        'All saved books will be removed from your wishlist.',
      confirmLabel: 'Clear wishlist',
      cancelLabel: 'Keep wishlist',
      variant: 'danger',
    });

    if (!confirmed) return;

    try {
      await clearWishlist().unwrap();
      notify.success('Your wishlist has been cleared.');
    } catch (err) {
      notify.error(
        getErrorMessage(err, 'Unable to clear your wishlist.')
      );
    }
  }

  if (isLoading) {
    return (
      <main className="shopping-page">
        <div className="shopping-state">
          <div className="shopping-state__spinner" />
          <p>Loading your wishlist...</p>
        </div>
      </main>
    );
  }

  if (isError && !wishlist) {
    return (
      <main className="shopping-page">
        <div className="shopping-state">
          <Heart size={38} />
          <h1>Unable to load your wishlist</h1>
          <p role="alert">
            {getErrorMessage(error, 'Something went wrong. Please try again.')}
          </p>
          <button
            type="button"
            className="shopping-button shopping-button--primary"
            onClick={() => void refetch()}
          >
            Try again
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="shopping-page">
      <div className="shopping-container">
        <div className="shopping-heading">
          <div>
            <span className="shopping-eyebrow">YOUR PERSONAL COLLECTION</span>
            <h1>My Wishlist</h1>
            <p>
              {items.length} {items.length === 1 ? 'book' : 'books'} saved for later
            </p>
          </div>

          <Link to="/books" className="shopping-back-link">
            <BookOpen size={17} />
            Discover more books
          </Link>
        </div>

        {isError && (
          <p className="shopping-alert" role="alert">
            {getErrorMessage(error, 'Unable to refresh your wishlist.')}
          </p>
        )}

        {items.length === 0 ? (
          <section className="shopping-empty">
            <div className="shopping-empty__icon shopping-empty__icon--heart">
              <Heart size={34} />
            </div>
            <h2>Your wishlist is looking a little empty</h2>
            <p>
              Save books that catch your eye and come back to them whenever
              you're ready.
            </p>
            <Link
              to="/books"
              className="shopping-button shopping-button--primary"
            >
              Discover books
            </Link>
          </section>
        ) : (
          <section className="wishlist-section" aria-label="Saved books">
            <div className="wishlist-section__header">
              <h2>Saved Books</h2>

              <button
                type="button"
                className="shopping-text-button shopping-text-button--danger"
                disabled={isMutating}
                onClick={() => void handleClear()}
              >
                <Trash2 size={15} />
                Clear wishlist
              </button>
            </div>

            <div className="wishlist-grid">
              {items.map((item) => {
                const book = item.Book;

                if (!book) {
                  return (
                    <article className="wishlist-card wishlist-card--missing" key={item.id}>
                      <div className="wishlist-card__missing-icon">
                        <BookOpen size={30} />
                      </div>

                      <div className="wishlist-card__content">
                        <h3>Book no longer available</h3>
                        <p>
                          This book may have been removed from the catalogue.
                        </p>

                        <button
                          type="button"
                          className="shopping-text-button shopping-text-button--danger"
                          disabled={isMutating}
                          onClick={() => void handleRemove(item.id)}
                        >
                          <Trash2 size={15} />
                          Remove from wishlist
                        </button>
                      </div>
                    </article>
                  );
                }

                const rating = Number(book.rating);
                const hasRating = Number.isFinite(rating) && rating > 0;

                return (
                  <article className="wishlist-card" key={item.id}>
                    <div className="wishlist-card__cover-wrap">
                      <Link
                        to={`/books/${book.id}`}
                        className="wishlist-card__cover"
                        aria-label={`View ${book.title}`}
                      >
                        {book.coverImageUrl ? (
                          <img
                            src={book.coverImageUrl}
                            alt={`Cover of ${book.title}`}
                          />
                        ) : (
                          <div className="wishlist-card__cover-placeholder">
                            <BookOpen size={34} />
                            <span>BookNest</span>
                          </div>
                        )}
                      </Link>

                      <button
                        type="button"
                        className="wishlist-card__heart is-active"
                        aria-label={`Remove ${book.title} from wishlist`}
                        aria-pressed="true"
                        disabled={isMutating}
                        onClick={() => void handleRemove(item.id)}
                      >
                        <Heart size={19} fill="currentColor" />
                      </button>
                    </div>

                    <div className="wishlist-card__content">
                      <Link
                        to={`/books/${book.id}`}
                        className="wishlist-card__title"
                      >
                        {book.title}
                      </Link>

                      <p className="wishlist-card__author">
                        by {book.author}
                      </p>

                      {hasRating && (
                        <p className="wishlist-card__rating">
                          <span aria-label={`${rating.toFixed(1)} out of 5 stars`}>
                            ★
                          </span>
                          {rating.toFixed(1)} / 5
                        </p>
                      )}

                      <strong className="wishlist-card__price">
                        Rs. {Number(book.price).toFixed(2)}
                      </strong>

                      <span
                        className={`wishlist-card__stock ${book.stock > 0
                          ? 'wishlist-card__stock--available'
                          : 'wishlist-card__stock--unavailable'
                          }`}
                      >
                        {book.stock > 0 ? 'In stock' : 'Out of stock'}
                      </span>

                      <div className="wishlist-card__actions">
                        <Link
                          to={`/books/${book.id}`}
                          className="shopping-button shopping-button--secondary"
                        >
                          View book
                        </Link>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}

export default Wishlist;
