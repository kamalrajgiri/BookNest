import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  BookOpen,
  House,
  Library,
  ShoppingCart,
  Heart,
  Package,
  Bell,
  LayoutDashboard,
  LogOut,
  Menu,
  X,
  UserRound,
} from 'lucide-react';
import { useGetNotificationsQuery } from '../../services/notificationApi';
import '../../pages/Notifications.css';
import { logout as logoutUser } from '../../features/auth/authSlice';
import { useAppDispatch, useAppSelector } from '../../store/hooks';

function Navbar() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();

  const { user } = useAppSelector((state) => state.auth);
  const [menuOpen, setMenuOpen] = useState(false);
  const { data: notificationData } = useGetNotificationsQuery(undefined, {
    skip: user?.role !== 'customer',
    pollingInterval: 30000,
  });

  const unreadCount = notificationData?.unreadCount ?? 0;

  function closeMenu() {
    setMenuOpen(false);
  }

  async function handleLogout() {
    closeMenu();

    try {
      await dispatch(logoutUser()).unwrap();
    } catch {
      // Local authentication state is cleared even if the API fails.
    } finally {
      navigate('/login', { replace: true });
    }
  }

  function navLinkClass({ isActive }: { isActive: boolean }) {
    return `navbar__link${isActive ? ' navbar__link--active' : ''}`;
  }

  return (
    <header className="navbar">
      <div className="navbar__inner">
        <Link to="/" className="navbar__brand" onClick={closeMenu}>
          <span className="navbar__brand-icon">
            <BookOpen size={23} strokeWidth={1.8} />
          </span>

          <span>BookNest</span>
        </Link>

        <button
          type="button"
          className="navbar__toggle"
          aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={menuOpen}
          aria-controls="navbar-menu"
          onClick={() => setMenuOpen((current) => !current)}
        >
          {menuOpen ? <X size={23} /> : <Menu size={23} />}
        </button>

        <div
          id="navbar-menu"
          className={`navbar__menu${menuOpen ? ' navbar__menu--open' : ''}`}
        >
          <nav className="navbar__primary" aria-label="Main navigation">
            <NavLink to="/" end className={navLinkClass} onClick={closeMenu}>
              <House size={17} />
              <span>Home</span>
            </NavLink>

            <NavLink to="/books" className={navLinkClass} onClick={closeMenu}>
              <Library size={17} />
              <span>Explore Books</span>
            </NavLink>
          </nav>

          <nav className="navbar__account" aria-label="Account navigation">
            {!user ? (
              <>
                <NavLink
                  to="/login"
                  className={navLinkClass}
                  onClick={closeMenu}
                >
                  Login
                </NavLink>

                <NavLink
                  to="/register"
                  className="navbar__register"
                  onClick={closeMenu}
                >
                  Create Account
                </NavLink>
              </>
            ) : (
              <>
                <span className="navbar__greeting">
                  <UserRound size={17} />
                  <span>Hello, {user.name}</span>
                </span>

                {user.role === 'customer' && (
                  <>
                    <NavLink to="/cart" className={navLinkClass} onClick={closeMenu}>
                      <ShoppingCart size={17} />
                      <span>Cart</span>
                    </NavLink>

                    <NavLink to="/wishlist" className={navLinkClass} onClick={closeMenu}>
                      <Heart size={17} />
                      <span>Wishlist</span>
                    </NavLink>

                    <NavLink to="/orders" className={navLinkClass} onClick={closeMenu}>
                      <Package size={17} />
                      <span>Orders</span>
                    </NavLink>

                    <NavLink
                      to="/notifications"
                      className={navLinkClass}
                      onClick={closeMenu}
                    >
                      <Bell size={17} />
                      <span>Notifications</span>
                      {unreadCount > 0 && (
                        <span
                          className="navbar__badge"
                          aria-label={`${unreadCount} unread notifications`}
                        >
                          {unreadCount > 9 ? '9+' : unreadCount}
                        </span>
                      )}
                    </NavLink>
                  </>
                )}

                {user.role === 'admin' && (
                  <NavLink
                    to="/admin"
                    className={navLinkClass}
                    onClick={closeMenu}
                  >
                    <LayoutDashboard size={17} />
                    <span>Dashboard</span>
                  </NavLink>
                )}

                <button
                  type="button"
                  className="navbar__logout"
                  onClick={() => void handleLogout()}
                >
                  <LogOut size={17} />
                  <span>Logout</span>
                </button>
              </>
            )}
          </nav>
        </div>
      </div>
    </header>
  );
}

export default Navbar;
