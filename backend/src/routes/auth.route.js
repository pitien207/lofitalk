import express from "express";
import {
  login,
  logout,
  googleConfig,
  googleLogin,
  signup,
  onboard,
  verifySignupCode,
  updatePassword,
  requestPasswordReset,
  resetPassword,
} from "../controllers/auth.controller.js";
import { protectRoute } from "../middleware/auth.middleware.js";
import { requireScalarFields, validate } from "../middleware/validate.middleware.js";
import * as S from "../validation/schemas.js";
import {
  forgotPasswordEmailLimiter,
  forgotPasswordIpLimiter,
  googleLoginLimiter,
  loginAccountLimiter,
  loginIpLimiter,
  resetPasswordLimiter,
  signupEmailLimiter,
  signupIpLimiter,
  verifyCodeLimiter,
} from "../middleware/rateLimit.middleware.js";

const router = express.Router();

// Google's popup flow: require X-Requested-With so a cross-site form cannot post a code
// from the attacker's Google account (login CSRF). A custom header forces a CORS preflight.
const requireGoogleXhr = (req, res, next) => {
  if (req.get("X-Requested-With") !== "XmlHttpRequest") {
    return res.status(400).json({ message: "Missing X-Requested-With header" });
  }
  next();
};

router.post(
  "/signup",
  requireScalarFields("email", "password", "fullName"),
  signupIpLimiter,
  signupEmailLimiter,
  validate({ body: S.signupBody }),
  signup
);
router.post(
  "/verify-code",
  requireScalarFields("email", "code"),
  verifyCodeLimiter,
  validate({ body: S.verifyCodeBody }),
  verifySignupCode
);
router.post(
  "/login",
  requireScalarFields("email", "password"),
  loginIpLimiter,
  loginAccountLimiter,
  validate({ body: S.loginBody }),
  login
);
router.get("/google/config", googleConfig);
router.post(
  "/google",
  requireGoogleXhr,
  requireScalarFields("code"),
  googleLoginLimiter,
  validate({ body: S.googleLoginBody }),
  googleLogin
);
router.post("/logout", logout);
router.post(
  "/forgot-password",
  requireScalarFields("email"),
  forgotPasswordIpLimiter,
  forgotPasswordEmailLimiter,
  validate({ body: S.forgotPasswordBody }),
  requestPasswordReset
);
router.post(
  "/reset-password",
  requireScalarFields("email", "code", "newPassword"),
  resetPasswordLimiter,
  validate({ body: S.resetPasswordBody }),
  resetPassword
);

router.post(
  "/onboarding",
  protectRoute,
  validate({ body: S.onboardingBody }),
  onboard
);
router.put(
  "/password",
  protectRoute,
  requireScalarFields("currentPassword", "newPassword", "googleCode"),
  validate({ body: S.updatePasswordBody }),
  updatePassword
);

// check if user is logged in
router.get("/me", protectRoute, (req, res) => {
  res.status(200).json({
    success: true,
    user: { ...req.user.toJSON(), hasPassword: req.user.hasPassword !== false },
  });
});

export default router;
