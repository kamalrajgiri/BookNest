import './AppLoadingScreen.css';

function AppLoadingScreen() {
  return (
    <main className="app-loading" role="status" aria-live="polite">
      <div className="app-loading__content">
        <div className="app-loading__book" aria-hidden="true">
          <span className="app-loading__book-page" />
          <span className="app-loading__book-page" />
        </div>

        <h1 className="app-loading__brand">BookNest</h1>

        <p className="app-loading__message">
          Preparing your reading experience...
        </p>

        <div className="app-loading__indicator" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>

        <p className="app-loading__caption">
          Just a moment
        </p>
      </div>
    </main>
  );
}

export default AppLoadingScreen;
