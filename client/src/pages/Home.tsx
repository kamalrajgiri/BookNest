import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  BookMarked,
  Sparkles,
} from 'lucide-react';

import { useAppSelector } from '../store/hooks';
import FeaturedBooks from '../components/books/FeaturedBooks';

function Home() {
  const { user } = useAppSelector((state) => state.auth);

  return (
    <div className="home-page">
      <section className="home-hero">
        <div className="home-hero__content">
          <span className="home-eyebrow">
            <Sparkles size={15} />
            A little world between the pages
          </span>

          <h1 className="home-hero__title">
            Discover stories.
            <br />
            <span>Find your next favourite.</span>
          </h1>

          <p className="home-hero__description">
            From timeless classics to fresh new voices, discover books
            that inspire, entertain, and stay with you long after
            the final page.
          </p>

          <div className="home-hero__actions">
            <Link to="/books" className="home-button home-button--primary">
              Explore the collection
              <ArrowRight size={18} />
            </Link>

            {!user && (
              <Link
                to="/register"
                className="home-button home-button--secondary"
              >
                Join BookNest
              </Link>
            )}
          </div>

          {user && (
            <p className="home-hero__welcome">
              Welcome back, {user.name}. Your next great read is waiting.
            </p>
          )}

          <div className="home-hero__trust">
            <div className="home-hero__trust-icon">
              <BookMarked size={19} />
            </div>
            <span>A place for every kind of reader</span>
          </div>
        </div>

        <div className="home-hero__visual" aria-hidden="true">
          <div className="home-visual-card">
            <div className="home-visual-card__top">
              <BookOpen size={23} />
              <span>YOUR NEXT CHAPTER</span>
            </div>

            <div className="home-visual-card__art">
              <div className="home-visual-card__circle" />
              <div className="home-visual-card__book">
                <div className="home-visual-card__book-line" />
                <div className="home-visual-card__book-line" />
                <div className="home-visual-card__book-line" />
                <BookOpen size={42} />
              </div>
            </div>

            <div className="home-visual-card__bottom">
              <span>Read. Discover. Repeat.</span>
              <span className="home-visual-card__dot" />
            </div>
          </div>

          <div className="home-visual-note home-visual-note--top">
            <Sparkles size={16} />
            Stories worth keeping
          </div>

          <div className="home-visual-note home-visual-note--bottom">
            <BookOpen size={16} />
            Find your next favourite
          </div>
        </div>
      </section>
      <FeaturedBooks />

      <section className="home-intro">
        <span className="home-eyebrow">THE BOOKNEST EXPERIENCE</span>
        <h2>More than books. A world of discovery.</h2>
        <p>
          Browse a growing collection, save the books you love,
          and keep your reading journey in one place.
        </p>

        <div className="home-benefits">
          <article className="home-benefit">
            <div className="home-benefit__icon">
              <BookOpen size={22} />
            </div>
            <h3>Explore</h3>
            <p>Discover books across different interests and genres.</p>
          </article>

          <article className="home-benefit">
            <div className="home-benefit__icon">
              <BookMarked size={22} />
            </div>
            <h3>Save your favourites</h3>
            <p>Keep your wishlist close and revisit books you love.</p>
          </article>

          <article className="home-benefit">
            <div className="home-benefit__icon">
              <Sparkles size={22} />
            </div>
            <h3>Enjoy the journey</h3>
            <p>Manage your orders and make every read count.</p>
          </article>
        </div>
      </section>
    </div>
  );
}

export default Home;
