import { Outlet } from 'react-router-dom';
import Navbar from './Navbar';

function AppLayout() {
  return (
    <div className="app-layout">
      <Navbar />

      <main className="app-layout__main">
        <Outlet />
      </main>

      <footer className="app-footer">
        <div className="app-footer__inner">
          <LinkToHome />

          <p className="app-footer__copyright">
            © {new Date().getFullYear()} BookNest. All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  );
}

function LinkToHome() {
  return (
    <a className="app-footer__brand" href="/">
      BookNest
    </a>
  );
}

export default AppLayout;
