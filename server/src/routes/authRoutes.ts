import { Router } from "express";
import { register, login, refresh, logout, googleLogin, verifyEmail, resendVerificationEmail } from "../controllers/authController.js";

const router = Router();

router.post('/register', register);
router.post('/verify-email', verifyEmail);
router.post('/resend-verification', resendVerificationEmail);
router.post('/login', login);
router.post('/refresh', refresh);
router.post('/logout', logout);
router.post('/google', googleLogin);

export default router;