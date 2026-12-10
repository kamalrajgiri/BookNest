import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
    ArrowLeft,
    ArrowRight,
    BookOpen,
    Mail,
    LoaderCircle,
} from 'lucide-react';

import {
    verifyEmail,
    resendVerificationEmail,
} from '../services/authService';

import { useAppDispatch } from '../store/hooks';
import {
    clearAuthError,
} from '../features/auth/authSlice';
import { useUI } from '../context/ui-context';

interface VerifyEmailLocationState {
    email?: string;
    [key: string]: unknown;
}

function VerifyEmail() {
    const location = useLocation();
    const navigate = useNavigate();
    const dispatch = useAppDispatch();
    const { notify } = useUI();

    const state = location.state as VerifyEmailLocationState | null;

    const [email, setEmail] = useState(state?.email ?? '');
    const [code, setCode] = useState('');
    const [isVerifying, setIsVerifying] = useState(false);
    const [isResending, setIsResending] = useState(false);

    async function handleVerify(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();

        if (!email.trim() || !/^\d{6}$/.test(code)) {
            notify.warning('Enter a valid email address and six-digit code.');
            return;
        }

        try {
            setIsVerifying(true);
            const response = await verifyEmail(email.trim(), code);
            dispatch(clearAuthError());
            notify.success(response.message || 'Email verified successfully.');
            navigate('/login', {
                replace: true,
                state: {
                    ...state,
                    email: email.trim(),
                },
            });
        } catch (err) {
            notify.error(
                typeof err === 'string'
                    ? err
                    : err instanceof Error
                        ? err.message
                        : 'Email verification failed.'
            );
        } finally {
            setIsVerifying(false);
        }
    }

    async function handleResend() {
        if (!email.trim()) {
            notify.warning('Enter your email address first.');
            return;
        }

        try {
            setIsResending(true);
            const response = await resendVerificationEmail(email.trim());
            notify.info(response.message);
        } catch (err) {
            notify.error(
                typeof err === 'string'
                    ? err
                    : err instanceof Error
                        ? err.message
                        : 'Unable to resend verification code.'
            );
        } finally {
            setIsResending(false);
        }
    }

    return (
        <main className="auth-page">
            <div className="auth-shell">
                <section className="auth-panel" aria-labelledby="verify-title">
                    <Link to="/register" state= {state} className="auth-back-link">
                        <ArrowLeft size={16} />
                        Back to registration
                    </Link>

                    <div className="auth-brand">
                        <span className="auth-brand__icon">
                            <BookOpen size={23} />
                        </span>
                        <span>BookNest</span>
                    </div>

                    <div className="auth-heading">
                        <span className="auth-eyebrow">EMAIL VERIFICATION</span>
                        <h1 id="verify-title">Check your inbox.</h1>
                        <p>
                            Enter the six-digit verification code sent to your email
                            address. The code expires after 10 minutes.
                        </p>
                    </div>

                    <form className="auth-form" onSubmit={handleVerify} noValidate>
                        <div className="auth-field">
                            <label htmlFor="verify-email">Email address</label>
                            <div className="auth-control">
                                <Mail size={18} aria-hidden="true" />
                                <input
                                    id="verify-email"
                                    type="email"
                                    placeholder="you@example.com"
                                    autoComplete="email"
                                    value={email}
                                    onChange={(event) => {
                                        setEmail(event.target.value);
                                    }}
                                    required
                                />
                            </div>
                        </div>

                        <div className="auth-field">
                            <label htmlFor="verify-code">Verification code</label>
                            <div className="auth-control">
                                <Mail size={18} aria-hidden="true" />
                                <input
                                    id="verify-code"
                                    type="text"
                                    inputMode="numeric"
                                    autoComplete="one-time-code"
                                    placeholder="Enter 6-digit code"
                                    maxLength={6}
                                    value={code}
                                    onChange={(event) => {
                                        setCode(event.target.value.replace(/\D/g, '').slice(0, 6));
                                    }}
                                    required
                                />
                            </div>
                        </div>

                        <button
                            className="auth-submit"
                            type="submit"
                            disabled={isVerifying || isResending}
                            aria-busy={isVerifying}
                        >
                            {isVerifying ? (
                                <>
                                    <LoaderCircle className="auth-submit__spinner" size={18} />
                                    Verifying...
                                </>
                            ) : (
                                <>
                                    Verify email
                                    <ArrowRight size={18} />
                                </>
                            )}
                        </button>
                    </form>

                    <p className="auth-footer">
                        Didn't receive a code?{' '}
                        <button
                            type="button"
                            className="auth-link-button"
                            onClick={handleResend}
                            disabled={isResending || isVerifying}
                        >
                            {isResending ? 'Sending...' : 'Resend code'}
                        </button>
                    </p>

                    <p className="auth-footer">
                        Already verified? <Link to="/login" state= {state}>Sign in</Link>
                    </p>
                </section>

                <aside className="auth-showcase auth-showcase--login">
                    <div className="auth-showcase__content">
                        <span className="auth-showcase__eyebrow">
                            ONE LAST STEP
                        </span>
                        <h2>Your bookshelf is waiting.</h2>
                        <p>
                            Verify your email address to activate your BookNest account
                            and start discovering your next favorite story.
                        </p>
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

export default VerifyEmail;
