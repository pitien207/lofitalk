import express from "express";
import { protectRoute, requireAdmin } from "../middleware/auth.middleware.js";
import {
  requireObjectIdParam,
  requireScalarFields,
  validate,
} from "../middleware/validate.middleware.js";
import * as S from "../validation/schemas.js";
import {
  accountDeletionLimiter,
  reportLimiter,
} from "../middleware/rateLimit.middleware.js";
import { deleteMyAccount } from "../controllers/account.controller.js";
import {
  acceptFriendRequest,
  cancelFriendRequest,
  declineFriendRequest,
  deleteFriendRequest,
  getOnlineUsersCount,
  getFriendFilterStatus,
  getFriendRequests,
  getFortuneCookie,
  getMyFriends,
  getOutgoingFriendReqs,
  getRecommendedUsers,
  getUserProfile,
  openFortuneCookie,
  resetMyFortuneCookie,
  removeFriend,
  sendFriendRequest,
  getCurrentUser,
  blockUser,
  unblockUser,
  getBlockedUsers,
  reportUser,
} from "../controllers/user.controller.js";
import {
  deleteAdminNotificationForUser,
  listAdminNotificationsForUser,
} from "../controllers/adminNotification.controller.js";

const router = express.Router();

router.param("id", requireObjectIdParam);

// apply auth middleware to all routes
router.use(protectRoute);

router.get("/", validate({ query: S.recommendedUsersQuery }), getRecommendedUsers);
router.get("/friend-filter-status", getFriendFilterStatus);
router.get("/online-count", getOnlineUsersCount);
router.get("/friends", validate({ query: S.listPageQuery }), getMyFriends);
router.get("/blocked", getBlockedUsers);
router.get("/me", getCurrentUser);
router.get("/profile/:id", getUserProfile);
router.get("/fortune-cookie", getFortuneCookie);
router.post(
  "/fortune-cookie",
  validate({ body: S.fortuneCookieBody }),
  openFortuneCookie
);
// Admins only: reset their own cookie to test the opening again.
router.delete("/fortune-cookie", requireAdmin, resetMyFortuneCookie);
router.delete("/friends/:id", removeFriend);
router.post("/block/:id", blockUser);
router.delete("/block/:id", unblockUser);
router.post(
  "/report/:id",
  reportLimiter,
  validate({ body: S.reportBody }),
  reportUser
);
router.delete(
  "/me",
  requireScalarFields("password", "googleCode"),
  accountDeletionLimiter,
  validate({ body: S.deleteAccountBody }),
  deleteMyAccount
);
router.delete("/friend-request/:id/cancel", cancelFriendRequest);
router.delete("/friend-request/:id", deleteFriendRequest);

router.post("/friend-request/:id", sendFriendRequest);
router.put("/friend-request/:id/accept", acceptFriendRequest);
router.put("/friend-request/:id/decline", declineFriendRequest);

router.get("/friend-requests", getFriendRequests);
router.get("/outgoing-friend-requests", getOutgoingFriendReqs);
router.get("/notifications", listAdminNotificationsForUser);
router.delete("/notifications/:id", deleteAdminNotificationForUser);

export default router;
