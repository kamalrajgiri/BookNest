
import { useEffect, useState } from 'react';
import {
  Search,
  SlidersHorizontal,
  X,
  ChevronLeft,
  ChevronRight,
  BookOpen,
} from 'lucide-react';

import BookCard from '../components/books/BookCard';
import { useGetBooksQuery } from '../services/bookApi';

function Books() {
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [debouncedMinPrice, setDebouncedMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [debouncedMaxPrice, setDebouncedMaxPrice] = useState('');

  const [minRating, setMinRating] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      setDebouncedSearch(search);
      setDebouncedMinPrice(minPrice)
      setDebouncedMaxPrice(maxPrice);
    }, 1000);

    return () => clearTimeout(timeoutId);
  }, [search, minPrice, maxPrice]);

  const {
    data: response,
    isLoading,
    isFetching,
    error,
    refetch,
  } = useGetBooksQuery({
    search: debouncedSearch,
    minPrice: debouncedMinPrice === '' ? undefined : Number(debouncedMinPrice),
    maxPrice: debouncedMaxPrice === '' ? undefined : Number(debouncedMaxPrice),
    minRating: minRating === '' ? undefined : Number(minRating),
    page,
    limit: 10,
  });

  const books = response?.data ?? [];
  const pagination = response?.pagination ?? null;

  const loading = isLoading || (isFetching && !response);

  const errorMessage =
    error && 'data' in error
      ? typeof error.data === 'object' &&
        error.data !== null &&
        'message' in error.data &&
        typeof error.data.message === 'string'
        ? error.data.message
        : 'Unable to load books.'
      : 'Unable to load books.';

  function handleFilterChange(
    setter: (value: string) => void,
    value: string
  ) {
    setter(value);
    setPage(1);
  }

  function clearFilters() {
    setSearch('');
    setDebouncedSearch('');
    setMinPrice('');
    setDebouncedMinPrice('');
    setMaxPrice('');
      setDebouncedMaxPrice('');

    setMinRating('');
    setPage(1);
  }

  const hasActiveFilters =
    search !== '' ||
    minPrice !== '' ||
    maxPrice !== '' ||
    minRating !== '';

  return (
    <div className="books-page">
      <header className="books-page__header">
        <div>
          <span className="books-page__eyebrow">
            <BookOpen size={15} />
            FIND YOUR NEXT READ
          </span>

          <h1>Explore Books</h1>

          <p>
            Discover your next favourite from our growing collection.
          </p>
        </div>
      </header>

      <div className="books-search">
        <Search size={20} className="books-search__icon" />

        <input
          id="book-search"
          type="search"
          aria-label="Search books by title or author"
          placeholder="Search by book title or author..."
          value={search}
          onChange={(event) =>
            handleFilterChange(setSearch, event.target.value)
          }
        />

        {search && (
          <button
            type="button"
            className="books-search__clear"
            aria-label="Clear search"
            onClick={() => handleFilterChange(setSearch, '')}
          >
            <X size={18} />
          </button>
        )}
      </div>

      <div className="books-layout">
        <aside className="books-filters" aria-label="Book filters">
          <div className="books-filters__header">
            <div>
              <SlidersHorizontal size={18} />
              <h2>Filters</h2>
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                className="books-filters__reset"
                onClick={clearFilters}
              >
                Reset
              </button>
            )}
          </div>

          <div className="books-filter-group">
            <label htmlFor="minPrice">Minimum price</label>

            <div className="books-filter-input">
              <span>Rs.</span>
              <input
                id="minPrice"
                type="number"
                min="0"
                placeholder="0"
                value={minPrice}
                onChange={(event) =>
                  handleFilterChange(setMinPrice, event.target.value)
                }
              />
            </div>
          </div>

          <div className="books-filter-group">
            <label htmlFor="maxPrice">Maximum price</label>

            <div className="books-filter-input">
              <span>Rs.</span>
              <input
                id="maxPrice"
                type="number"
                min="0"
                placeholder="Any"
                value={maxPrice}
                onChange={(event) =>
                  handleFilterChange(setMaxPrice, event.target.value)
                }
              />
            </div>
          </div>

          <div className="books-filter-group">
            <label htmlFor="minRating">Minimum rating</label>

            <select
              id="minRating"
              value={minRating}
              onChange={(event) =>
                handleFilterChange(setMinRating, event.target.value)
              }
            >
              <option value="">All ratings</option>
              <option value="1">1+ stars</option>
              <option value="2">2+ stars</option>
              <option value="3">3+ stars</option>
              <option value="4">4+ stars</option>
              <option value="5">5 stars</option>
            </select>
          </div>
        </aside>

        <section className="books-results" aria-label="Book results">
          <div className="books-results__heading">
            <div>
              {!loading && !error && (
                <>
                  <h2>Our Collection</h2>
                  <p>
                    {pagination?.totalBooks ?? books.length}{' '}
                    {(pagination?.totalBooks ?? books.length) === 1
                      ? 'book'
                      : 'books'}{' '}
                    found
                  </p>
                </>
              )}

              {(loading || error) && <h2>Our Collection</h2>}
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                className="books-results__clear"
                onClick={clearFilters}
              >
                Clear filters
              </button>
            )}
          </div>

          {loading && (
            <div className="books-state" role="status">
              <div className="books-state__spinner" />
              <p>Finding books for you...</p>
            </div>
          )}

          {!loading && error && (
            <div className="books-state books-state--error" role="alert">
              <BookOpen size={30} />
              <h3>We couldn't load the books</h3>
              <p>{errorMessage}</p>

              <button
                type="button"
                className="books-state__button"
                onClick={() => refetch()}
              >
                Try again
              </button>
            </div>
          )}

          {!loading && !error && books.length === 0 && (
            <div className="books-state">
              <BookOpen size={34} />
              <h3>No books found</h3>
              <p>Try changing your search or filters.</p>

              {hasActiveFilters && (
                <button
                  type="button"
                  className="books-state__button"
                  onClick={clearFilters}
                >
                  Clear filters
                </button>
              )}
            </div>
          )}

          {!loading && !error && books.length > 0 && (
            <>
              <div className="books-grid">
                {books.map((book) => (
                  <BookCard key={book.id} book={book} />
                ))}
              </div>

              {pagination && pagination.totalPages > 1 && (
                <nav
                  className="books-pagination"
                  aria-label="Books pagination"
                >
                  <button
                    type="button"
                    className="books-pagination__button"
                    disabled={!pagination.hasPreviousPage}
                    onClick={() =>
                      setPage((current) => Math.max(1, current - 1))
                    }
                  >
                    <ChevronLeft size={17} />
                    Previous
                  </button>

                  <span className="books-pagination__info">
                    Page <strong>{pagination.currentPage}</strong> of{' '}
                    <strong>{pagination.totalPages}</strong>
                  </span>

                  <button
                    type="button"
                    className="books-pagination__button"
                    disabled={!pagination.hasNextPage}
                    onClick={() => setPage((current) => current + 1)}
                  >
                    Next
                    <ChevronRight size={17} />
                  </button>
                </nav>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}

export default Books;
