
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Heart,
  LoaderCircle,
  MessageSquare,
  Pencil,
  ShoppingCart,
  Star,
  Trash2,
} from 'lucide-react';

import { useUI } from '../context/ui-context';
import {
  useGetBookReviewsQuery,
  useCreateReviewMutation,
  useUpdateReviewMutation,
  useDeleteReviewMutation,
} from '../services/reviewApi';
import { useGetBookByIdQuery } from '../services/bookApi';
import { useAddCartItemMutation } from '../services/cartApi';
import {
  useGetWishlistQuery,
  useAddWishlistItemMutation,
  useRemoveWishlistItemMutation,
} from '../services/wishlistApi';
import type { Review } from '../types/review';
import { useAppSelector } from '../store/hooks';

const REVIEW_PAGE_SIZE = 10;

function RatingStars({
  rating,
  size = 18,
}: {
  rating: number;
  size?: number;
}) {
  return (
    <span className="book-details__stars" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          size={size}
          fill={star <= Math.round(rating) ? 'currentColor' : 'none'}
          strokeWidth={1.8}
        />
      ))}
    </span>
  );
}

function BookDetails() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { confirm, notify } = useUI();

  const user = useAppSelector((state) => state.auth.user);
  const isAdmin = user?.role === 'admin';
  const authStatus = useAppSelector((state) => state.auth.status);

  const [wishlistPending, setWishlistPending] = useState(false);

  const validBookId = id && /^[1-9]\d*$/.test(id)
    ? Number(id)
    : undefined;

  const {
    data: book = null,
    isLoading: loading,
    error: bookQueryError,
  } = useGetBookByIdQuery(validBookId!, {
    skip: validBookId === undefined,
  });

  const error =
    validBookId === undefined
      ? 'Invalid book ID.'
      : bookQueryError && 'data' in bookQueryError
        ? typeof bookQueryError.data === 'object' &&
          bookQueryError.data !== null &&
          'message' in bookQueryError.data &&
          typeof bookQueryError.data.message === 'string'
          ? bookQueryError.data.message
          : 'Unable to load book.'
        : null;

  const {
    data: wishlist,
    isLoading: wishlistLoading,
  } = useGetWishlistQuery(undefined, {
    skip: authStatus !== 'authenticated' || !user || isAdmin,
  });

  const [addCartItem, { isLoading: addingToCart }] =
    useAddCartItemMutation();

  const [addWishlistItem] = useAddWishlistItemMutation();
  const [removeWishlistItem] = useRemoveWishlistItemMutation();

  const wishlistItem = wishlist?.WishlistItems.find(
    (item) => item.bookId === book?.id
  );

  const isWishlisted = Boolean(wishlistItem);

  const [cartMessage, setCartMessage] = useState<string | null>(null);
  const [reviewPage, setReviewPage] = useState(1);
  const [reviewMessage, setReviewMessage] = useState<string | null>(null);

  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const [editingReviewId, setEditingReviewId] = useState<number | null>(null);
  const [editingRating, setEditingRating] = useState(5);
  const [editingComment, setEditingComment] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingReviewId, setDeletingReviewId] = useState<number | null>(null);
  const {
    data: reviewsResponse,
    isFetching: reviewsLoading,
    error: reviewsQueryError,
  } = useGetBookReviewsQuery(
    {
      bookId: validBookId ?? 0,
      page: reviewPage,
      limit: REVIEW_PAGE_SIZE,
    },
    {
      skip: validBookId === undefined,
    }
  );

  const reviews = reviewsResponse?.data ?? [];
  const totalReviews = reviewsResponse?.pagination.totalReviews ?? 0;
  const totalReviewPages = reviewsResponse?.pagination.totalPages ?? 0;

  const [mutationReviewError, setMutationReviewError] =
    useState<string | null>(null);

  const reviewError =
    mutationReviewError ??
    (reviewsQueryError
      ? 'data' in reviewsQueryError
        ? typeof reviewsQueryError.data === 'object' &&
          reviewsQueryError.data !== null &&
          'message' in reviewsQueryError.data
          ? String(reviewsQueryError.data.message)
          : 'Unable to load reviews.'
        : reviewsQueryError.message ?? 'Unable to load reviews.'
      : null);
  const [createReviewMutation] = useCreateReviewMutation();
  const [updateReviewMutation] = useUpdateReviewMutation();
  const [deleteReviewMutation] = useDeleteReviewMutation();

  async function handleAddToCart() {
    if (!book) return;

    if (!user) {
      navigate('/login', {
        state: {
          from: { pathname: `/books/${book.id}` },
          pendingAction: 'cart',
          bookId: book.id,
          book,
        },
      });
      return;
    }

    try {
      setCartMessage(null);

      await addCartItem({
        bookId: book.id,
        quantity: 1,
        book,
      }).unwrap();

      setCartMessage('Book added to your cart successfully.');
    } catch (err) {
      setCartMessage(
        err instanceof Error ? err.message : 'Unable to add book to cart.'
      );
    }
  }

  async function handleToggleWishlist() {
    if (!book || wishlistPending || authStatus === 'loading') return;

    if (!user) {
      navigate('/login', {
        state: {
          from: { pathname: `/books/${book.id}` },
          pendingAction: 'wishlist',
          bookId: book.id,
          book,
        },
      });
      return;
    }

    if (wishlistLoading) return;

    setWishlistPending(true);

    try {
      if (wishlistItem) {
        await removeWishlistItem(wishlistItem.id).unwrap();

        notify.success('Book removed from your wishlist.');
      } else {
        await addWishlistItem({
          bookId: book.id,
          book,
        }).unwrap();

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
      setWishlistPending(false);
    }
  }

  async function handleCreateReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!book) return;

    if (!user) {
      navigate('/login', {
        state: { from: { pathname: `/books/${book.id}` } },
      });
      return;
    }

    try {
      setSubmittingReview(true);
      setMutationReviewError(null);
      setReviewMessage(null);

      await createReviewMutation({
        bookId: book.id,
        rating,
        comment: comment.trim() || null,
      }).unwrap();

      setRating(5);
      setComment('');
      setReviewPage(1);

      setReviewMessage('Your review was submitted successfully.');
    } catch (err) {
      setMutationReviewError(
        err instanceof Error ? err.message : 'Unable to submit review.'
      );
    } finally {
      setSubmittingReview(false);
    }
  }

  function startEditing(review: Review) {
    setEditingReviewId(review.id);
    setEditingRating(review.rating);
    setEditingComment(review.comment ?? '');
    setMutationReviewError(null);
    setReviewMessage(null);
  }

  function cancelEditing() {
    setEditingReviewId(null);
    setEditingRating(5);
    setEditingComment('');
  }

  async function handleUpdateReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!book || editingReviewId === null) return;
    try {
      setSavingEdit(true);
      setMutationReviewError(null);
      setReviewMessage(null);

      await updateReviewMutation({
        bookId: book.id,
        reviewId: editingReviewId,
        rating: editingRating,
        comment: editingComment.trim() || null,
      }).unwrap();

      cancelEditing();
      setReviewMessage('Your review was updated successfully.');
    } catch (err) {
      setMutationReviewError(
        err instanceof Error ? err.message : 'Unable to update review.'
      );
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDeleteReview(reviewId: number) {
    if (!book) return;
    const confirmed = await confirm({
      title: 'Delete your review?',
      message:
        'This review will be permanently deleted. This action cannot be undone.',
      confirmLabel: 'Delete review',
      cancelLabel: 'Keep review',
      variant: 'danger',
    });

    if (!confirmed) return;

    try {
      setDeletingReviewId(reviewId);
      setMutationReviewError(null);
      setReviewMessage(null);

      await deleteReviewMutation({
        bookId: book.id,
        reviewId,
      }).unwrap();
      if (editingReviewId === reviewId) {
        cancelEditing();
      }
      notify.success('Your review was deleted successfully.');
      setReviewMessage('Your review was deleted successfully.');
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to delete review.';

      setMutationReviewError(message);
      notify.error(message);
    } finally {
      setDeletingReviewId(null);
    }
  }

  if (loading) {
    return (
      <div className="book-details-state">
        <LoaderCircle className="book-details-state__spinner" size={32} />
        <p>Loading book details...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="book-details-state book-details-state--error" role="alert">
        <BookOpen size={36} />
        <h2>We couldn't load this book</h2>
        <p>{error}</p>
        <Link to="/books" className="book-details__back-button">
          <ArrowLeft size={17} /> Back to books
        </Link>
      </div>
    );
  }

  if (!book) {
    return (
      <div className="book-details-state">
        <BookOpen size={36} />
        <h2>Book not found</h2>
        <Link to="/books" className="book-details__back-button">
          <ArrowLeft size={17} /> Browse books
        </Link>
      </div>
    );
  }

  const ownReview = user
    ? reviews.find((review) => review.userId === user.id)
    : undefined;

  const ratingValue = Number(book.rating) || 0;
  const priceValue = Number(book.price) || 0;

  return (
    <div className="book-details-page">
      <div className="book-details__container">
        <nav className="book-details__breadcrumb" aria-label="Breadcrumb">
          <Link to="/">Home</Link>
          <span>/</span>
          <Link to="/books">Books</Link>
          <span>/</span>
          <span className="book-details__breadcrumb-current">{book.title}</span>
        </nav>

        <Link to="/books" className="book-details__back-link">
          <ArrowLeft size={17} />
          Back to collection
        </Link>

        <section className="book-details__product">
          <div className="book-details__cover-panel">
            {book.coverImageUrl ? (
              <img
                className="book-details__cover-image"
                src={book.coverImageUrl}
                alt={`Cover of ${book.title}`}
              />
            ) : (
              <div className="book-details__cover-placeholder">
                <BookOpen size={64} strokeWidth={1.2} />
                <span>BookNest</span>
              </div>
            )}
          </div>

          <div className="book-details__information">
            <span className="book-details__eyebrow">BOOKNEST COLLECTION</span>
            <h1>{book.title}</h1>
            <p className="book-details__author">By {book.author}</p>

            <div className="book-details__rating-summary">
              <RatingStars rating={ratingValue} />
              <strong>{ratingValue.toFixed(1)}</strong>
              <span>({totalReviews} {totalReviews === 1 ? 'review' : 'reviews'})</span>
            </div>

            <div className="book-details__price">
              Rs. {priceValue.toFixed(2)}
            </div>

            <div className={`book-details__stock ${book.stock > 0 ? 'is-available' : 'is-unavailable'}`}>
              <span className="book-details__stock-dot" />
              {book.stock > 0
                ? `${book.stock} copies available`
                : 'Currently out of stock'}
            </div>

            <div className="book-details__description">
              <h2>About this book</h2>
              <p>{book.description || 'No description is available for this book yet.'}</p>
            </div>

            {!isAdmin && (
              <div className="book-details__purchase">
                <button
                  type="button"
                  className="book-details__cart-button"
                  disabled={book.stock <= 0 || addingToCart}
                  onClick={() => void handleAddToCart()}
                >
                  {addingToCart ? (
                    <LoaderCircle size={18} className="book-details-state__spinner" />
                  ) : (
                    <ShoppingCart size={18} />
                  )}
                  {addingToCart ? 'Adding to cart...' : 'Add to cart'}
                </button>

                <button
                  type="button"
                  className={`book-details__wishlist-button ${isWishlisted ? 'is-active' : ''
                    }`}
                  onClick={() => void handleToggleWishlist()}
                  disabled={
                    wishlistPending ||
                    wishlistLoading ||
                    authStatus === 'loading'
                  }
                  aria-label={
                    isWishlisted
                      ? 'Remove from wishlist'
                      : 'Add to wishlist'
                  }
                  aria-pressed={isWishlisted}
                  title={
                    isWishlisted
                      ? 'Remove from wishlist'
                      : 'Add to wishlist'
                  }
                >
                  {wishlistPending ? (
                    <LoaderCircle
                      size={19}
                      className="book-details-state__spinner"
                    />
                  ) : (
                    <Heart
                      size={19}
                      fill={isWishlisted ? 'currentColor' : 'none'}
                    />
                  )}
                </button>
              </div>
            )}

            {cartMessage && !isAdmin && (
              <p className="book-details__feedback" role="status">
                <CheckCircle2 size={17} />
                {cartMessage}
              </p>
            )}

            {!isAdmin && (
              <div className="book-details__secure-note">
                <BookOpen size={16} />
                Discover your next great read with BookNest.
              </div>
            )}
          </div>
        </section>

        <section className="book-details__reviews" id="reviews">
          <div className="book-details__section-heading">
            <div>
              <span className="book-details__eyebrow">COMMUNITY FEEDBACK</span>
              <h2>What readers are saying</h2>
              <p>Thoughts and experiences shared by our readers.</p>
            </div>
            <div className="book-details__review-count">
              <MessageSquare size={19} />
              {totalReviews} {totalReviews === 1 ? 'Review' : 'Reviews'}
            </div>
          </div>

          {reviewError && (
            <div className="book-details__alert book-details__alert--error" role="alert">
              {reviewError}
            </div>
          )}

          {reviewMessage && (
            <div className="book-details__alert book-details__alert--success" role="status">
              <CheckCircle2 size={17} />
              {reviewMessage}
            </div>
          )}

          {reviewsLoading ? (
            <div className="book-details__reviews-loading">
              <LoaderCircle className="book-details-state__spinner" size={25} />
              Loading reader reviews...
            </div>
          ) : reviews.length === 0 ? (
            <div className="book-details__empty-reviews">
              <MessageSquare size={32} />
              <h3>No reviews yet</h3>
              <p>Be the first reader to share your thoughts about this book.</p>
            </div>
          ) : (
            <div className="book-details__review-list">
              {reviews.map((review) => {
                const isOwnReview = user?.id === review.userId;
                const isEditing = editingReviewId === review.id;

                return (
                  <article className="book-details__review-card" key={review.id}>
                    <div className="book-details__review-avatar">
                      {(review.User.name || 'R').charAt(0).toUpperCase()}
                    </div>

                    <div className="book-details__review-content">
                      <div className="book-details__review-top">
                        <div>
                          <h3>{review.User.name}</h3>
                          <div className="book-details__review-meta">
                            <RatingStars rating={review.rating} size={15} />
                            <span>
                              {new Date(review.createdAt).toLocaleDateString()}
                            </span>
                          </div>
                        </div>

                        {isOwnReview && !isEditing && (
                          <div className="book-details__review-actions">
                            <button
                              type="button"
                              onClick={() => startEditing(review)}
                              aria-label="Edit your review"
                              title="Edit review"
                            >
                              <Pencil size={16} />
                            </button>
                            <button
                              type="button"
                              className="is-delete"
                              disabled={deletingReviewId === review.id}
                              onClick={() => void handleDeleteReview(review.id)}
                              aria-label="Delete your review"
                              title="Delete review"
                            >
                              {deletingReviewId === review.id ? (
                                <LoaderCircle size={16} className="book-details-state__spinner" />
                              ) : (
                                <Trash2 size={16} />
                              )}
                            </button>
                          </div>
                        )}
                      </div>

                      {isEditing ? (
                        <form className="book-details__edit-form" onSubmit={handleUpdateReview}>
                          <label htmlFor={`edit-rating-${review.id}`}>Your rating</label>
                          <select
                            id={`edit-rating-${review.id}`}
                            value={editingRating}
                            onChange={(event) => setEditingRating(Number(event.target.value))}
                          >
                            {[5, 4, 3, 2, 1].map((value) => (
                              <option key={value} value={value}>{value} / 5 stars</option>
                            ))}
                          </select>

                          <label htmlFor={`edit-comment-${review.id}`}>Your comment</label>
                          <textarea
                            id={`edit-comment-${review.id}`}
                            value={editingComment}
                            maxLength={2000}
                            onChange={(event) => setEditingComment(event.target.value)}
                          />

                          <div className="book-details__form-actions">
                            <button type="submit" disabled={savingEdit}>
                              {savingEdit ? 'Saving...' : 'Save changes'}
                            </button>
                            <button type="button" className="is-secondary" onClick={cancelEditing} disabled={savingEdit}>
                              Cancel
                            </button>
                          </div>
                        </form>
                      ) : (
                        <p className="book-details__review-comment">
                          {review.comment || 'This reader left a rating without a comment.'}
                        </p>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {totalReviewPages > 1 && (
            <nav className="book-details__pagination" aria-label="Review pagination">
              <button
                type="button"
                disabled={reviewPage <= 1 || reviewsLoading}
                onClick={() => setReviewPage((page) => page - 1)}
              >
                <ChevronLeft size={17} /> Previous
              </button>
              <span>Page <strong>{reviewPage}</strong> of {totalReviewPages}</span>
              <button
                type="button"
                disabled={reviewPage >= totalReviewPages || reviewsLoading}
                onClick={() => setReviewPage((page) => page + 1)}
              >
                Next <ChevronRight size={17} />
              </button>
            </nav>
          )}
        </section>

        {!isAdmin && (
          <section className="book-details__write-review">
            <div className="book-details__write-review-heading">
              <span className="book-details__eyebrow">YOUR EXPERIENCE MATTERS</span>
              <h2>Share your thoughts</h2>
              <p>Help other readers decide if this book is right for them.</p>
            </div>

            {!user ? (
              <div className="book-details__login-prompt">
                <p>Please log in to write a review.</p>
                <Link
                  to="/login"
                  state={{ from: { pathname: `/books/${book.id}` } }}
                >
                  Log in to review
                </Link>
              </div>
            ) : ownReview ? (
              <div className="book-details__already-reviewed">
                <CheckCircle2 size={21} />
                <p>You have already reviewed this book. You can edit your review above.</p>
              </div>
            ) : (
              <form className="book-details__review-form" onSubmit={handleCreateReview}>
                <div className="book-details__form-field">
                  <label htmlFor="review-rating">Your rating</label>
                  <select
                    id="review-rating"
                    value={rating}
                    onChange={(event) => setRating(Number(event.target.value))}
                  >
                    {[5, 4, 3, 2, 1].map((value) => (
                      <option key={value} value={value}>{value} / 5 stars</option>
                    ))}
                  </select>
                </div>

                <div className="book-details__form-field">
                  <label htmlFor="review-comment">Your review <span>(optional)</span></label>
                  <textarea
                    id="review-comment"
                    value={comment}
                    maxLength={2000}
                    placeholder="What did you enjoy about this book? Share your thoughts..."
                    onChange={(event) => setComment(event.target.value)}
                  />
                  <span className="book-details__character-count">{comment.length}/2000</span>
                </div>

                <button type="submit" className="book-details__submit-review" disabled={submittingReview}>
                  {submittingReview ? (
                    <LoaderCircle size={18} className="book-details-state__spinner" />
                  ) : (
                    <MessageSquare size={18} />
                  )}
                  {submittingReview ? 'Submitting review...' : 'Submit review'}
                </button>
              </form>
            )}
          </section>
        )}
      </div>
    </div>
  );
}

export default BookDetails;
