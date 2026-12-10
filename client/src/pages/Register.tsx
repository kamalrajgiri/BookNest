import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  UserRound,
} from 'lucide-react';

import {
  registerSchema,
  type RegisterFormValues,
} from '../features/auth/authSchemas';

import {
  register as registerUser,
  loginWithGoogle,
  clearAuthError,
} from '../features/auth/authSlice';

import { useAppDispatch } from '../store/hooks';
import GoogleSignInButton from '../components/common/GoogleSignInButton';
import { useUI } from '../context/ui-context';
import { useAddCartItemMutation } from '../services/cartApi';
import { useAddWishlistItemMutation } from '../services/wishlistApi';
import type { Book } from '../types/book';

interface RegisterLocationState {
  email?: string;
  from?: {
    pathname?: string;
  };
  pendingAction?: 'cart' | 'wishlist';
  bookId?: number;
  book?: Book;
}
function Register() {
  const dispatch = useAppDispatch();
  const { notify } = useUI();
  const navigate = useNavigate();
  const location = useLocation();
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [addCartItem] = useAddCartItemMutation();
  const [addWishlistItem] = useAddWishlistItemMutation();

  const state = location.state as RegisterLocationState | null;


  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: yupResolver(registerSchema),
    defaultValues: {
      name: '',
      email: '',
      password: '',
      confirmPassword: '',
    },
  });

  async function onSubmit(values: RegisterFormValues) {
    dispatch(clearAuthError());
    try {
      const result = await dispatch(
        registerUser({
          name: values.name,
          email: values.email,
          password: values.password,
        })
      ).unwrap();
      if (result.requiresVerification) {
        notify.success('Verification code sent to your email');

        navigate('/verify-email', {
          replace: true,
          state: { ...location.state, email: values.email },
        });
      } else {
        notify.success('Account created. Please log in.');
        navigate('/login', {
          replace: true,
          state: {
            ...location.state,
            email: values.email,
          }
        });
      }
    } catch (err) {
      notify.error(
        typeof err === 'string'
          ? err
          : err instanceof Error
            ? err.message
            : 'Registration failed.'
      );
      dispatch(clearAuthError());
    }
  }

  async function continueAfterGoogleLogin() {
    const bookId = state?.bookId;

    const isValidBookId =
      typeof bookId === 'number' &&
      Number.isSafeInteger(bookId) &&
      bookId > 0;

    if (isValidBookId && state?.pendingAction === 'cart') {
      await addCartItem({
        bookId,
        quantity: 1,
        book: state.book,
      }).unwrap();

      navigate('/cart', { replace: true });
      return;
    }

    if (isValidBookId && state?.pendingAction === 'wishlist') {
      await addWishlistItem({
        bookId,
        book: state.book,
      }).unwrap();

      navigate('/wishlist', { replace: true });
      return;
    }

    navigate(state?.from?.pathname ?? '/', { replace: true });
  }

async function onGoogleCredential(credential: string) {
  try {
    await dispatch(loginWithGoogle(credential)).unwrap();

    notify.success('Successfully signed in with Google!');
  } catch (err) {
    notify.error(
      err instanceof Error
        ? err.message
        : typeof err === 'string'
          ? err
          : 'Google sign-in failed. Please try again.'
    );
    return;
  }

  try {
    await continueAfterGoogleLogin();
  } catch (err) {
    notify.error(
      err instanceof Error
        ? err.message
        : 'You are signed in, but the requested book action failed.'
    );
  }
}

  return (
    <main className="auth-page">
      <div className="auth-shell auth-shell--register">
        <section className="auth-panel" aria-labelledby="register-title">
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
            <span className="auth-eyebrow">START YOUR JOURNEY</span>
            <h1>Make room for a new story.</h1>
            <p>
              Create your BookNest account and keep your favorite books
              and orders together in one place.
            </p>
          </div>

          <form
            className="auth-form"
            onSubmit={handleSubmit(onSubmit)}
            noValidate
          >
            <div className="auth-field">
              <label htmlFor="register-name">Full name</label>
              <div
                className={`auth-control ${errors.name ? 'auth-control--invalid' : ''
                  }`}
              >
                <UserRound size={18} aria-hidden="true" />
                <input
                  id="register-name"
                  type="text"
                  placeholder="Your full name"
                  autoComplete="name"
                  aria-invalid={Boolean(errors.name)}
                  aria-describedby={
                    errors.name ? 'register-name-error' : undefined
                  }
                  {...register('name', {
                    onChange: () => dispatch(clearAuthError()),
                  })}
                />
              </div>
              {errors.name && (
                <p
                  className="auth-field-error"
                  id="register-name-error"
                  role="alert"
                >
                  {errors.name.message}
                </p>
              )}
            </div>

            <div className="auth-field">
              <label htmlFor="register-email">Email address</label>
              <div
                className={`auth-control ${errors.email ? 'auth-control--invalid' : ''
                  }`}
              >
                <Mail size={18} aria-hidden="true" />
                <input
                  id="register-email"
                  type="email"
                  placeholder="you@example.com"
                  autoComplete="email"
                  aria-invalid={Boolean(errors.email)}
                  aria-describedby={
                    errors.email ? 'register-email-error' : undefined
                  }
                  {...register('email', {
                    onChange: () => dispatch(clearAuthError()),
                  })}
                />
              </div>
              {errors.email && (
                <p
                  className="auth-field-error"
                  id="register-email-error"
                  role="alert"
                >
                  {errors.email.message}
                </p>
              )}
            </div>

            <div className="auth-field">
              <label htmlFor="register-password">Password</label>
              <div
                className={`auth-control ${errors.password ? 'auth-control--invalid' : ''
                  }`}
              >
                <LockKeyhole size={18} aria-hidden="true" />
                <input
                  id="register-password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Create a password"
                  autoComplete="new-password"
                  aria-invalid={Boolean(errors.password)}
                  aria-describedby={
                    errors.password ? 'register-password-error' : undefined
                  }
                  {...register('password', {
                    onChange: () => dispatch(clearAuthError()),
                  })}
                />
                <button
                  className="auth-password-toggle"
                  type="button"
                  onClick={() => setShowPassword((current) => !current)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              {errors.password && (
                <p
                  className="auth-field-error"
                  id="register-password-error"
                  role="alert"
                >
                  {errors.password.message}
                </p>
              )}
            </div>

            <div className="auth-field">
              <label htmlFor="register-confirm-password">
                Confirm password
              </label>
              <div
                className={`auth-control ${errors.confirmPassword ? 'auth-control--invalid' : ''
                  }`}
              >
                <LockKeyhole size={18} aria-hidden="true" />
                <input
                  id="register-confirm-password"
                  type={showConfirmPassword ? 'text' : 'password'}
                  placeholder="Enter your password again"
                  autoComplete="new-password"
                  aria-invalid={Boolean(errors.confirmPassword)}
                  aria-describedby={
                    errors.confirmPassword
                      ? 'register-confirm-password-error'
                      : undefined
                  }
                  {...register('confirmPassword', {
                    onChange: () => dispatch(clearAuthError()),
                  })}
                />
                <button
                  className="auth-password-toggle"
                  type="button"
                  onClick={() =>
                    setShowConfirmPassword((current) => !current)
                  }
                  aria-label={
                    showConfirmPassword
                      ? 'Hide confirm password'
                      : 'Show confirm password'
                  }
                  aria-pressed={showConfirmPassword}
                >
                  {showConfirmPassword ? (
                    <EyeOff size={18} />
                  ) : (
                    <Eye size={18} />
                  )}
                </button>
              </div>
              {errors.confirmPassword && (
                <p
                  className="auth-field-error"
                  id="register-confirm-password-error"
                  role="alert"
                >
                  {errors.confirmPassword.message}
                </p>
              )}
            </div>

            <button
              className="auth-submit"
              type="submit"
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Creating account...' : 'Create my account'}
              {!isSubmitting && <ArrowRight size={18} />}
            </button>
          </form>

          <div className="auth-divider">
            <span>or sign up with</span>
          </div>

          <div className="auth-google">
            <GoogleSignInButton onCredential={onGoogleCredential} />
          </div>

          <p className="auth-footer">
            Already have an account?{' '} <Link to="/login" state={location.state} >Sign in</Link>
          </p>
        </section>

        <aside className="auth-showcase auth-showcase--register">
          <div className="auth-showcase__content">
            <span className="auth-showcase__eyebrow">
              YOUR PERSONAL BOOKSHELF
            </span>
            <h2>Every great journey begins with a page.</h2>
            <p>
              Build your reading list, discover books worth sharing,
              and return to the stories you love.
            </p>

            <div className="auth-showcase__book-art" aria-hidden="true">
              <div className="auth-book auth-book--one">
                <span>BEGIN WITH</span>
                <strong>CURIOUSITY</strong>
                <small>Explore something new</small>
              </div>
              <div className="auth-book auth-book--two">
                <span>THE NEXT</span>
                <strong>ADVENTURE</strong>
                <small>One page at a time</small>
              </div>
              <div className="auth-book auth-book--three">
                <BookOpen size={28} />
                <strong>YOUR STORY</strong>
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

export default Register;
