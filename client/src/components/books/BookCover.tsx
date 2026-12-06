import { useState } from 'react';

interface BookCoverProps {
  title: string;
  author: string;
  bookId: number;
  coverImageUrl?: string | null;
}

function BookCover({
  title,
  author,
  bookId,
  coverImageUrl,
}: BookCoverProps) {
  const coverStyle = (Math.abs(bookId) % 5) + 1;

  // Keep track of the last seen coverImageUrl to reset failure state during render
  const [prevCoverImageUrl, setPrevCoverImageUrl] = useState(coverImageUrl);
  const [imageFailed, setImageFailed] = useState(false);

  if (prevCoverImageUrl !== coverImageUrl) {
    setPrevCoverImageUrl(coverImageUrl);
    setImageFailed(false);
  }

  if (coverImageUrl && !imageFailed) {
    return (
      <div className="book-cover book-cover--has-image">
        <img
          className="book-cover__image"
          src={coverImageUrl}
          alt={`${title} by ${author}`}
          loading="lazy"
          onError={() => setImageFailed(true)}
        />
      </div>
    );
  }

  return (
    <div
      className={`book-cover book-cover--${coverStyle}`}
      role="img"
      aria-label={`Book cover placeholder for ${title} by ${author}`}
    >
      <span className="book-cover__brand">BOOKNEST</span>

      <div className="book-cover__content">
        <span className="book-cover__ornament">✦</span>
        <h3>{title}</h3>
        <p>{author}</p>
      </div>

      <span className="book-cover__footer">A BOOK TO REMEMBER</span>
    </div>
  );
}

export default BookCover;