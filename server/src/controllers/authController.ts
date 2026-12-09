import type { Request, Response } from 'express';
import { UniqueConstraintError, Op } from 'sequelize';

import { sequelize } from '../config/database.js';
import User from '../models/User.js';
import Cart from '../models/Cart.js';
import Wishlist from '../models/Wishlist.js';
import RefreshToken from '../models/RefreshToken.js';

import { hashPassword, comparePassword } from '../utils/password.js';
import { OAuth2Client } from 'google-auth-library';
import { config as env } from '../config/env.js';
import { randomInt } from 'node:crypto';
import EmailVerification from '../models/EmailVerification.js';
import { sendVerificationEmail } from '../services/emailService.js';

import {
    generateAccessToken,
    generateRefreshToken,
    verifyRefreshToken,
    hashToken,
    type RefreshTokenPayload,
} from '../utils/token.js';

// --------------------------------------------------
// REFRESH COOKIE CONFIGURATION
// --------------------------------------------------

const isProduction = env.nodeEnv === 'production';

const refreshCookieOptions = {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? 'none' as const : 'lax' as const,
    path: '/api/auth',
};

const googleClient = new OAuth2Client(env.googleClientId);
const OTP_EXPIRY_MS = 10 * 60 * 1000;
const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;

function generateVerificationCode(): string {
    return randomInt(100000, 1000000).toString();
}

// --------------------------------------------------
// REGISTER
// --------------------------------------------------

export async function register(
    req: Request,
    res: Response
): Promise<void> {
    try {
        const { name, email, password } = req.body;

        if (
            typeof name !== 'string' ||
            typeof email !== 'string' ||
            typeof password !== 'string' ||
            !name.trim() ||
            !email.trim() ||
            password.length === 0
        ) {
            res.status(400).json({
                message: 'Name, email, and password are required.',
            });
            return;
        }

        const normalizedName = name.trim();
        const normalizedEmail = email.trim().toLowerCase();

        if (normalizedName.length > 150 || normalizedEmail.length > 255) {
            res.status(400).json({
                message: 'Name or email exceeds the allowed length.',
            });
            return;
        }

        if (
            password.length < 8 ||
            Buffer.byteLength(password, 'utf8') > 72
        ) {
            res.status(400).json({
                message:
                    'Password must be at least 8 characters and no more than 72 UTF-8 bytes.',
            });
            return;
        }

        const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

        if (!emailPattern.test(normalizedEmail)) {
            res.status(400).json({
                message: 'Please provide a valid email address.',
            });
            return;
        }

        const existingUser = await User.findOne({
            where: { email: normalizedEmail },
        });

        if (existingUser) {
            res.status(409).json({
                message: 'An account with this email already exists.',
            });
            return;
        }

        const passwordHash = await hashPassword(password);
        const verificationCode = generateVerificationCode();
        const codeHash = await hashPassword(verificationCode);


        const createdUser = await sequelize.transaction(
            async (transaction) => {
                const user = await User.create(
                    {
                        name: normalizedName,
                        email: normalizedEmail,
                        passwordHash,
                        role: 'customer',
                        emailVerified: !env.emailVerificationRequired,
                    },
                    { transaction }
                );

                await Cart.create(
                    { userId: user.id },
                    { transaction }
                );

                await Wishlist.create(
                    { userId: user.id },
                    { transaction }
                );
                if (env.emailVerificationRequired) {
                    await EmailVerification.create(
                        {
                            userId: user.id,
                            codeHash,
                            expiresAt: new Date(Date.now() + OTP_EXPIRY_MS),
                            attempts: 0,
                            sentAt: new Date(),
                        },
                        { transaction }
                    );
                }
                return user;
            }
        );


        // Send the OTP after the database transaction commits.
        if (env.emailVerificationRequired) {
            try {
                await sendVerificationEmail(
                    normalizedEmail,
                    verificationCode
                );
            } catch (emailError) {
                console.error('[auth]: Verification email failed:', emailError);
                res.status(503).json({
                    message:
                        'Your account was created, but the verification email could not be sent. Please request a new code.',
                    requiresVerification: true,
                });
                return;
            }
        }

        res.status(201).json({
            message: env.emailVerificationRequired
                ? 'Registration successful. Please check your email for the verification code.'
                : 'Registration successful. You can now log in.',
            requiresVerification: env.emailVerificationRequired,
            user: {
                id: createdUser.id,
                name: createdUser.name,
                email: createdUser.email,
                role: createdUser.role,
            },
        });
    } catch (error) {
        if (error instanceof UniqueConstraintError) {
            res.status(409).json({
                message: 'An account with this email already exists.',
            });
            return;
        }
        console.error('[auth]: Regestritation failed', error);

        res.status(500).json({
            message: 'Internal server error during registration.',
        });
    }
}

// --------------------------------------------------
// VERIFY EMAIL
// --------------------------------------------------

export async function verifyEmail(
    req: Request,
    res: Response
): Promise<void> {
    try {
        const { email, code } = req.body;

        if (
            typeof email !== 'string' ||
            typeof code !== 'string' ||
            !email.trim() ||
            !/^\d{6}$/.test(code)
        ) {
            res.status(400).json({
                message: 'A valid email and six-digit verification code are required.',
            });
            return;
        }

        const normalizedEmail = email.trim().toLowerCase();

        const result = await sequelize.transaction(async (transaction) => {
            const user = await User.findOne({
                where: { email: normalizedEmail },
                transaction,
                lock: transaction.LOCK.UPDATE,
            });

            if (!user) {
                return 'invalid';
            }

            if (user.emailVerified) {
                return 'already_verified';
            }

            const verification = await EmailVerification.findOne({
                where: { userId: user.id },
                transaction,
                lock: transaction.LOCK.UPDATE,
            });

            if (!verification) {
                return 'invalid';
            }

            if (verification.expiresAt.getTime() <= Date.now()) {
                await verification.destroy({ transaction });
                return 'expired';
            }

            if (verification.attempts >= MAX_OTP_ATTEMPTS) {
                return 'attempts_exceeded';
            }

            const isCodeValid = await comparePassword(
                code,
                verification.codeHash
            );

            if (!isCodeValid) {
                const nextAttempts = verification.attempts + 1;

                await verification.update(
                    { attempts: nextAttempts },
                    { transaction }
                );

                return nextAttempts >= MAX_OTP_ATTEMPTS
                    ? 'attempts_exceeded'
                    : 'invalid';
            }

            await user.update(
                { emailVerified: true },
                { transaction }
            );

            // Delete immediately so the OTP cannot be reused.
            await verification.destroy({ transaction });

            return 'verified';
        });

        if (result === 'already_verified') {
            res.status(400).json({
                message: 'This email address is already verified.',
            });
            return;
        }

        if (result === 'expired') {
            res.status(400).json({
                message: 'Verification code has expired. Please request a new code.',
            });
            return;
        }

        if (result === 'attempts_exceeded') {
            res.status(429).json({
                message: 'Maximum verification attempts reached. Please request a new code.',
            });
            return;
        }

        if (result !== 'verified') {
            res.status(400).json({
                message: 'Invalid verification code.',
            });
            return;
        }

        res.status(200).json({
            message: 'Email verified successfully. You can now log in.',
        });
    } catch (error) {
        console.error('[auth]: Email verification failed:', error);

        res.status(500).json({
            message: 'Internal server error during email verification.',
        });
    }
}

// --------------------------------------------------
// RESEND EMAIL VERIFICATION
// --------------------------------------------------


export async function resendVerificationEmail(
    req: Request,
    res: Response
): Promise<void> {
    try {
        const { email } = req.body;

        if (typeof email !== 'string' || !email.trim()) {
            res.status(400).json({
                message: 'Email is required.',
            });
            return;
        }

        const normalizedEmail = email.trim().toLowerCase();

        const user = await User.findOne({
            where: { email: normalizedEmail },
        });

        // Use a generic response to avoid exposing account existence.
        const genericResponse = () => {
            res.status(200).json({
                message:
                    'If an unverified account exists for this email, a verification code will be sent.',
            });
        };

        if (!user || user.emailVerified || !user.passwordHash) {
            genericResponse();
            return;
        }

        const verificationCode = generateVerificationCode();
        const codeHash = await hashPassword(verificationCode);
        const now = new Date();

        const result = await sequelize.transaction(async (transaction) => {
            // Serialize resend requests for this user.
            const lockedUser = await User.findByPk(user.id, {
                transaction,
                lock: transaction.LOCK.UPDATE,
            });

            if (
                !lockedUser ||
                lockedUser.emailVerified ||
                !lockedUser.passwordHash
            ) {
                return 'not_eligible';
            }

            const existingVerification = await EmailVerification.findOne({
                where: { userId: lockedUser.id },
                transaction,
                lock: transaction.LOCK.UPDATE,
            });

            if (
                existingVerification &&
                now.getTime() - existingVerification.sentAt.getTime() <
                OTP_RESEND_COOLDOWN_MS
            ) {
                return 'cooldown';
            }

            const verificationData = {
                codeHash,
                expiresAt: new Date(now.getTime() + OTP_EXPIRY_MS),
                attempts: 0,
                sentAt: now,
            };

            if (existingVerification) {
                await existingVerification.update(
                    verificationData,
                    { transaction }
                );
            } else if (env.emailVerificationRequired) {
                await EmailVerification.create(
                    {
                        userId: lockedUser.id,
                        ...verificationData,
                    },
                    { transaction }
                );
            }

            return 'ready';
        });

        if (result === 'not_eligible') {
            genericResponse();
            return;
        }

        if (result === 'cooldown') {
            res.status(429).json({
                message: 'Please wait 60 seconds before requesting another code.',
            });
            return;
        }

        try {
            await sendVerificationEmail(
                normalizedEmail,
                verificationCode
            );
        } catch (emailError) {
            console.error('[auth]: Resend verification email failed:', emailError);

            res.status(503).json({
                message: 'Unable to send the verification email. Please try again later.',
            });
            return;
        }

        genericResponse();
    } catch (error) {
        console.error('[auth]: Resend verification failed:', error);

        res.status(500).json({
            message: 'Internal server error while resending verification email.',
        });
    }
}


// --------------------------------------------------
// LOGIN
// --------------------------------------------------

export async function login(
    req: Request,
    res: Response
): Promise<void> {
    try {
        const { email, password } = req.body;

        if (
            typeof email !== 'string' ||
            typeof password !== 'string' ||
            !email.trim() ||
            password.length === 0
        ) {
            res.status(400).json({
                message: 'Email and password are required.',
            });
            return;
        }

        const normalizedEmail = email.trim().toLowerCase();

        const user = await User.findOne({
            where: { email: normalizedEmail },
        });

        if (!user || !user.passwordHash) {
            res.status(401).json({
                message: 'Invalid email or password.',
            });
            return;
        }

        const isPasswordValid = await comparePassword(
            password,
            user.passwordHash
        );

        if (!isPasswordValid) {
            res.status(401).json({
                message: 'Invalid email or password.',
            });
            return;
        }

        if (!user.emailVerified) {
            res.status(403).json({
                message: 'Please verify your email before logging in.',
                requiresVerification: true,
            });
            return;
        }

        const accessToken = generateAccessToken({
            userId: user.id,
            role: user.role,
        });

        const refreshToken = generateRefreshToken({
            userId: user.id,
        });

        const tokenHash = hashToken(refreshToken);

        const expiresAt = new Date(
            Date.now() + env.jwtRefreshExpiresInMs
        );

        await RefreshToken.create({
            userId: user.id,
            tokenHash,
            expiresAt,
        });

        res.cookie('refreshToken', refreshToken, {
            ...refreshCookieOptions,
            maxAge: env.jwtRefreshExpiresInMs,
        });

        res.status(200).json({
            message: 'Login successful.',
            accessToken,
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                role: user.role,
            },
        });
    } catch {
        res.status(500).json({
            message: 'Internal server error during login.',
        });
    }
}

// --------------------------------------------------
// REFRESH TOKEN ROTATION
// --------------------------------------------------

export async function refresh(
    req: Request,
    res: Response
): Promise<void> {
    try {
        // 1. Read refresh token from HttpOnly cookie.
        const rawRefreshToken = req.cookies?.refreshToken;

        if (
            typeof rawRefreshToken !== 'string' ||
            !rawRefreshToken.trim()
        ) {
            res.status(401).json({
                message: 'Refresh token is missing.',
            });
            return;
        }

        // 2. Verify JWT signature and expiration.
        let payload: RefreshTokenPayload;

        try {
            payload = verifyRefreshToken(rawRefreshToken);
        } catch {
            res.status(401).json({
                message: 'Invalid or expired refresh token.',
            });
            return;
        }

        // 3. Find the corresponding database record.
        const tokenHash = hashToken(rawRefreshToken);

        const storedToken = await RefreshToken.findOne({
            where: {
                userId: payload.userId,
                tokenHash,
            },
        });

        if (
            !storedToken ||
            storedToken.revokedAt !== null ||
            storedToken.expiresAt.getTime() <= Date.now()
        ) {
            res.status(401).json({
                message: 'Refresh token is invalid or has been revoked.',
            });
            return;
        }

        // 4. Confirm that the account still exists and is active.
        const user = await User.findByPk(payload.userId);

        if (!user) {
            res.status(401).json({
                message: 'User account is unavailable.',
            });
            return;
        }

        if (!user.emailVerified) {
            await RefreshToken.update(
                { revokedAt: new Date() },
                {
                    where: {
                        id: storedToken.id,
                        revokedAt: null,
                    },
                }
            );

            res.clearCookie('refreshToken', refreshCookieOptions);

            res.status(403).json({
                message: 'Please verify your email before continuing.',
                requiresVerification: true,
            });
            return;
        }

        // 5. Atomically revoke the old token and create a new one.
        const newRefreshToken = await sequelize.transaction(
            async (transaction) => {
                const [updatedCount] = await RefreshToken.update(
                    {
                        revokedAt: new Date(),
                    },
                    {
                        where: {
                            id: storedToken.id,
                            revokedAt: null,
                            expiresAt: { [Op.gt]: new Date() },
                        },
                        transaction,
                    }
                );

                if (updatedCount !== 1) {
                    return null;
                }

                const generatedToken = generateRefreshToken({
                    userId: user.id,
                });

                await RefreshToken.create(
                    {
                        userId: user.id,
                        tokenHash: hashToken(generatedToken),
                        expiresAt: new Date(
                            Date.now() + env.jwtRefreshExpiresInMs
                        ),
                    },
                    { transaction }
                );

                return generatedToken;
            }
        );

        if (!newRefreshToken) {
            res.status(401).json({
                message: 'Refresh token has already been used or revoked.',
            });
            return;
        }

        // 6. Generate a new access token using the current database role.
        const accessToken = generateAccessToken({
            userId: user.id,
            role: user.role,
        });

        // 7. Replace the old refresh cookie with consistent options.
        res.cookie('refreshToken', newRefreshToken, {
            ...refreshCookieOptions,
            maxAge: env.jwtRefreshExpiresInMs,
        });

        // 8. Return the new access token and safe user details.
        res.status(200).json({
            message: 'Token refreshed successfully.',
            accessToken,
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                role: user.role,
            },
        });
    } catch {
        res.status(500).json({
            message: 'Internal server error during token refresh.',
        });
    }
}

// --------------------------------------------------
// LOGOUT
// --------------------------------------------------

export async function logout(
    req: Request,
    res: Response
): Promise<void> {
    try {
        const rawRefreshToken = req.cookies?.refreshToken;

        if (
            typeof rawRefreshToken === 'string' &&
            rawRefreshToken.trim()
        ) {
            const tokenHash = hashToken(rawRefreshToken);

            await RefreshToken.update(
                {
                    revokedAt: new Date(),
                },
                {
                    where: {
                        tokenHash,
                        revokedAt: null,
                    },
                }
            );
        }

        // Clear the cookie using the same options used when setting it.
        res.clearCookie('refreshToken', refreshCookieOptions);

        res.status(200).json({
            message: 'Logout successful.',
        });
    } catch {
        res.status(500).json({
            message: 'Internal server error during logout.',
        });
    }
}
// --------------------------------------------------
// GOOGLE LOGIN
// --------------------------------------------------

export async function googleLogin(
    req: Request,
    res: Response
): Promise<void> {
    try {
        if (!env.googleClientId) {
            res.status(503).json({
                message: 'Google authentication is not configured.',
            });
            return;
        }

        const { credential } = req.body;

        if (
            typeof credential !== 'string' ||
            !credential.trim()
        ) {
            res.status(400).json({
                message: 'Google credential is required.',
            });
            return;
        }

        // 1. Verify the Google ID token.
        let googlePayload;

        try {
            const ticket = await googleClient.verifyIdToken({
                idToken: credential,
                audience: env.googleClientId,
            });

            googlePayload = ticket.getPayload();
        } catch {
            res.status(401).json({
                message: 'Invalid Google credential.',
            });
            return;
        }

        if (
            !googlePayload ||
            !googlePayload.sub ||
            !googlePayload.email ||
            googlePayload.email_verified !== true
        ) {
            res.status(401).json({
                message: 'Google account email must be verified.',
            });
            return;
        }

        const googleId = googlePayload.sub;
        const email = googlePayload.email.trim().toLowerCase();
        const name = googlePayload.name?.trim() || email.split('@')[0];

        // 2. Find an existing account using Google's stable user ID.
        let user = await User.findOne({
            where: { googleId },
        });

        if (!user) {
            // 3. Do not automatically link password accounts by email.
            const existingEmailUser = await User.findOne({
                where: { email },
            });

            if (existingEmailUser) {
                res.status(409).json({
                    message:
                        'An account with this email already exists. Please log in using your password first.',
                });
                return;
            }

            // 4. Create a new customer and its cart/wishlist.
            user = await sequelize.transaction(async (transaction) => {
                const newUser = await User.create(
                    {
                        name,
                        email,
                        googleId,
                        passwordHash: null,
                        role: 'customer',
                        emailVerified: true,
                    },
                    { transaction }
                );

                await Cart.create(
                    { userId: newUser.id },
                    { transaction }
                );

                await Wishlist.create(
                    { userId: newUser.id },
                    { transaction }
                );

                return newUser;
            });
        }

        // 5. Issue the same JWT and refresh cookie as normal login.
        const accessToken = generateAccessToken({
            userId: user.id,
            role: user.role,
        });

        const refreshToken = generateRefreshToken({
            userId: user.id,
        });

        await RefreshToken.create({
            userId: user.id,
            tokenHash: hashToken(refreshToken),
            expiresAt: new Date(
                Date.now() + env.jwtRefreshExpiresInMs
            ),
        });

        res.cookie('refreshToken', refreshToken, {
            ...refreshCookieOptions,
            maxAge: env.jwtRefreshExpiresInMs,
        });

        res.status(200).json({
            message: 'Google login successful.',
            accessToken,
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                role: user.role,
            },
        });
    } catch (error) {
        if (error instanceof UniqueConstraintError) {
            res.status(409).json({
                message:
                    'An account with this Google email already exists. Please use the existing login method.',
            });
            return;
        }

        console.error('Google login failed:', error);

        res.status(500).json({
            message: 'Internal server error during Google login.',
        });
    }
}