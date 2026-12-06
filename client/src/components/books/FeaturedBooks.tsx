import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';

import BookCard from './BookCard';
import { getBooks } from '../../services/bookService';
import type { Book } from '../../types/book';

function FeaturedBooks() {
  const [books, setBooks] = useState<Book[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    async function fetchBooks() {
      try {
        const response = await getBooks({
          page: 1,
          limit: 4,
        });

        if (isMounted) {
          setBooks(response.data.slice(0, 4));
        }
      } catch (err) {
        if (isMounted) {
          setError(
            err instanceof Error
              ? err.message
              : 'Unable to load books.'
          );
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    void fetchBooks();

    return () => {
      isMounted = false;
    };
  }, []);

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

      {loading && (
        <p className="home-featured__message">Loading books...</p>
      )}

      {error && (
        <p className="home-featured__message" role="alert">
          {error}
        </p>
      )}

      {!loading && !error && books.length === 0 && (
        <p className="home-featured__message">
          Our collection is being updated. Please check back soon.
        </p>
      )}

      {!loading && !error && books.length > 0 && (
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
