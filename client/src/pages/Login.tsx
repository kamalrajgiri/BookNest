import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  LoaderCircle,
} from 'lucide-react';

import {
  loginSchema,
  type LoginFormValues,
} from '../features/auth/authSchemas';

import {
  login as loginUser,
  clearAuthError,
  loginWithGoogle,
} from '../features/auth/authSlice';

import { useAddCartItemMutation } from '../services/cartApi';
import { useAddWishlistItemMutation } from '../services/wishlistApi';
import type { Book } from '../types/book';
import GoogleSignInButton from '../components/common/GoogleSignInButton';

import { useAppDispatch } from '../store/hooks';
import { useUI } from '../context/ui-context';

interface LoginLocationState {
  registered?: boolean;
  verified?: boolean;
  verificationMessage?: string;
  email?: string;
  from?: {
    pathname?: string;
  };
  pendingAction?: 'cart' | 'wishlist';
  bookId?: number;
}

interface LoginError {
  message?: string;
  requiresVerification?: boolean;
}

interface LoginLocationState {
  registered?: boolean;
  verified?: boolean;
  verificationMessage?: string;
  email?: string;
  from?: {
    pathname?: string;
  };
  pendingAction?: 'cart' | 'wishlist';
  bookId?: number;
  book?: Book;
}

function Login() {
  const dispatch = useAppDispatch();
  const [addCartItem] = useAddCartItemMutation();
const [addWishlistItem] = useAddWishlistItemMutation();
  const navigate = useNavigate();
  const location = useLocation();
  const { notify } = useUI();

  const [actionError, setActionError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [requiresVerification, setRequiresVerification] = useState(false);

  const state = location.state as LoginLocationState | null;

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: yupResolver(loginSchema),
    defaultValues: {
      email: state?.email ?? '',
      password: '',
    },
  });

  const enteredEmail = watch('email');

  async function continueAfterLogin() {
  const bookId = state?.bookId;

  const isValidBookId =
    typeof bookId === 'number' &&
    Number.isSafeInteger(bookId) &&
    bookId > 0;

  if (isValidBookId && state?.pendingAction === 'cart') {
    try {
      await addCartItem({
        bookId,
        quantity: 1,
        book: state.book,
      }).unwrap();

      navigate('/cart', { replace: true });
      return;
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : 'Unable to add book to cart.'
      );
      return;
    }
  }

  if (isValidBookId && state?.pendingAction === 'wishlist') {
    try {
      await addWishlistItem({
        bookId,
        book: state.book,
      }).unwrap();

      navigate('/wishlist', { replace: true });
      return;
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : 'Unable to add book to wishlist.'
      );
      return;
    }
  }

  navigate(state?.from?.pathname ?? '/', { replace: true });
}

  async function onSubmit(values: LoginFormValues) {
    setActionError(null);
    setRequiresVerification(false);
    dispatch(clearAuthError());

    try {
      await dispatch(loginUser(values)).unwrap();

      notify.success('Welcome back to BookNest!');

      await continueAfterLogin();
    } catch (err) {
      const loginError =
        typeof err === 'object' && err !== null
          ? (err as LoginError)
          : null;

      const message =
        loginError?.message ??
        (typeof err === 'string'
          ? err
          : 'Login failed. Please try again.');

      notify.error(message);

      if (loginError?.requiresVerification === true) {
        setRequiresVerification(true);
      }

      dispatch(clearAuthError());
    }
  }

  async function onGoogleCredential(credential: string) {
    setActionError(null);
    setRequiresVerification(false);
    dispatch(clearAuthError());

    try {
      await dispatch(loginWithGoogle(credential)).unwrap();

      notify.success('Successfully signed in with Google!');

      await continueAfterLogin();
    } catch (err) {
      notify.error(
        typeof err === 'string'
          ? err
          : err instanceof Error
            ? err.message
            : 'Google login failed.'
      );

      dispatch(clearAuthError());
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-shell">
        <section className="auth-panel" aria-labelledby="login-title">
          <Link to="/" className="auth-back-link">
            <ArrowLeft size={16} />
            Back to bookstore
          </Link>

          <div className="auth-brand">
            <span className="auth-brand__icon">
              <BookOpen size={23} />
            </span>
            <span>BookNest</span>
          </div>

          <div className="auth-heading">
            <span className="auth-eyebrow">WELCOME BACK</span>

            <h1 id="login-title">
              Your next chapter starts here.
            </h1>

            <p>
              Sign in to continue exploring books, managing your wishlist,
              and keeping track of your orders.
            </p>
          </div>

          {actionError && (
            <div
              className="auth-message auth-message--error"
              role="alert"
            >
              <p>{actionError}</p>

              <p>
                You are logged in. You can try the action again from the
                book details page or visit your{' '}
                <Link to="/cart">cart</Link>.
              </p>

              <Link to="/books">Browse books</Link>
            </div>
          )}

          <form
            className="auth-form"
            onSubmit={handleSubmit(onSubmit)}
            noValidate
          >
            <div className="auth-field">
              <label htmlFor="login-email">
                Email address
              </label>

              <div
                className={`auth-control ${errors.email ? 'auth-control--invalid' : ''
                  }`}
              >
                <Mail size={18} aria-hidden="true" />

                <input
                  id="login-email"
                  type="email"
                  placeholder="you@example.com"
                  autoComplete="email"
                  aria-invalid={Boolean(errors.email)}
                  aria-describedby={
                    errors.email ? 'login-email-error' : undefined
                  }
                  {...register('email', {
                    onChange: () => {
                      setRequiresVerification(false);
                      dispatch(clearAuthError());
                    },
                  })}
                />
              </div>

              {errors.email && (
                <p
                  className="auth-field-error"
                  id="login-email-error"
                  role="alert"
                >
                  {errors.email.message}
                </p>
              )}
            </div>

            <div className="auth-field">
              <label htmlFor="login-password">
                Password
              </label>

              <div
                className={`auth-control ${errors.password ? 'auth-control--invalid' : ''
                  }`}
              >
                <LockKeyhole size={18} aria-hidden="true" />

                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  aria-invalid={Boolean(errors.password)}
                  aria-describedby={
                    errors.password
                      ? 'login-password-error'
                      : undefined
                  }
                  {...register('password', {
                    onChange: () => {
                      setRequiresVerification(false);
                      dispatch(clearAuthError());
                    },
                  })}
                />

                <button
                  className="auth-password-toggle"
                  type="button"
                  onClick={() =>
                    setShowPassword((current) => !current)
                  }
                  aria-label={
                    showPassword ? 'Hide password' : 'Show password'
                  }
                  aria-pressed={showPassword}
                >
                  {showPassword
                    ? <EyeOff size={18} />
                    : <Eye size={18} />}
                </button>
              </div>

              {errors.password && (
                <p
                  className="auth-field-error"
                  id="login-password-error"
                  role="alert"
                >
                  {errors.password.message}
                </p>
              )}
            </div>

            <button
              className="auth-submit"
              type="submit"
              disabled={isSubmitting}
              aria-busy={isSubmitting}
            >
              {isSubmitting ? (
                <>
                  <LoaderCircle
                    className="auth-submit__spinner"
                    size={18}
                    aria-hidden="true"
                  />
                  Signing in...
                </>
              ) : (
                <>
                  Sign in to BookNest
                  <ArrowRight size={18} />
                </>
              )}
            </button>
          </form>

          {requiresVerification && (
            <p className="auth-footer">
              Haven't verified your email yet?{' '}
              <Link
                to="/verify-email"
                state={{
                  email: enteredEmail || state?.email || '',
                }}
              >
                Verify your email
              </Link>
            </p>
          )}

          <div className="auth-divider">
            <span>or continue with</span>
          </div>

          <div className="auth-google">
            <GoogleSignInButton
              onCredential={onGoogleCredential}
            />
          </div>

          <p className="auth-footer">
            Don't have an account?{' '}
            <Link to="/register">Create an account</Link>
          </p>
        </section>

        <aside className="auth-showcase auth-showcase--login">
          <div className="auth-showcase__content">
            <span className="auth-showcase__eyebrow">
              A WORLD BETWEEN COVERS
            </span>

            <h2>Find stories that stay with you.</h2>

            <p>
              Discover your next favorite read, save the books you love,
              and enjoy a more personal reading experience.
            </p>

            <div
              className="auth-showcase__book-art"
              aria-hidden="true"
            >
              <div className="auth-book auth-book--one">
                <span>THE ART OF</span>
                <strong>STORIES</strong>
                <small>Every page, a new world</small>
              </div>

              <div className="auth-book auth-book--two">
                <span>THE QUIET</span>
                <strong>CHAPTER</strong>
                <small>A journey within</small>
              </div>

              <div className="auth-book auth-book--three">
                <BookOpen size={28} />
                <strong>READ MORE</strong>
              </div>
            </div>
          </div>

          <div className="auth-showcase__bottom">
            <BookOpen size={17} />
            <span>Discover. Read. Repeat.</span>
          </div>
        </aside>
      </div>
    </main>
  );
}

export default Login;