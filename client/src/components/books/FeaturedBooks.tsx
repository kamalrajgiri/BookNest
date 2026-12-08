
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';

import BookCard from './BookCard';
import { useGetBooksQuery } from '../../services/bookApi';

function FeaturedBooks() {
  const {
    data: response,
    isLoading,
    error,
  } = useGetBooksQuery({
    page: 1,
    limit: 4,
  });

  const books = response?.data.slice(0, 4) ?? [];

  const errorMessage =
    error && 'data' in error
      ? typeof error.data === 'object' &&
        error.data !== null &&
        'message' in error.data &&
        typeof error.data.message === 'string'
        ? error.data.message
        : 'Unable to load books.'
      : 'Unable to load books.';

  return (
    <section className="home-featured">
      <div className="home-section-heading">
        <div>
          <span className="home-eyebrow">A WORLD OF STORIES</span>
          <h2>From Our Collection</h2>
          <p>Find something interesting for your next reading session.</p>
        </div>

        <Link to="/books" className="home-section-heading__link">
          View all books
          <ArrowRight size={17} />
        </Link>
      </div>

      {isLoading && (
        <p className="home-featured__message">Loading books...</p>
      )}

      {error && (
        <p className="home-featured__message" role="alert">
          {errorMessage}
        </p>
      )}

      {!isLoading && !error && books.length === 0 && (
        <p className="home-featured__message">
          Our collection is being updated. Please check back soon.
        </p>
      )}

      {!isLoading && !error && books.length > 0 && (
        <div className="home-featured__grid">
          {books.map((book) => (
            <BookCard key={book.id} book={book} />
          ))}
        </div>
      )}
    </section>
  );
}

export default FeaturedBooks;
