import { Link } from 'react-router-dom';
import { ArrowLeft, BookOpen, ShieldX } from 'lucide-react';

function Unauthorized() {
  return (
    <main className="unauthorized-page">
      <div className="unauthorized-card">
        <Link to="/" className="unauthorized-brand">
          <span className="unauthorized-brand__icon">
            <BookOpen size={22} />
          </span>
          <span>BookNest</span>
        </Link>

        <div className="unauthorized-illustration">
          <ShieldX size={52} strokeWidth={1.4} />
        </div>

        <p className="unauthorized-code">ERROR 403</p>

        <h1>Access Denied</h1>

        <p className="unauthorized-description">
          You don't have permission to access this page.
          Please check your account permissions or return to the homepage.
        </p>

        <Link to="/" className="unauthorized-home-link">
          <ArrowLeft size={17} />
          Return to homepage
        </Link>
      </div>
    </main>
  );
}

export default Unauthorized;