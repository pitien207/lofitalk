import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import "./Avatar.js"; // registers the Avatar model used by the delete hooks below
import { ENERGY_MAX } from "../lib/energy.js";

const userSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
    },
    password: {
      type: String,
      required: true,
      minLength: 6,
    },
    // false for accounts created with "Sign in with Google": their password is a random
    // value nobody knows, so password checks use a Google re-confirmation instead.
    hasPassword: {
      type: Boolean,
      default: true,
    },
    // Google account subject ("sub"), set on the first Google sign-in.
    googleId: {
      type: String,
      default: undefined,
    },
    bio: {
      type: String,
      default: "",
    },
    gender: {
      type: String,
      default: "",
    },
    birthDate: {
      type: Date,
    },
    country: {
      type: String,
      default: "",
    },
    city: {
      type: String,
      default: "",
    },
    birthCountry: {
      type: String,
      default: "",
    },
    birthCity: {
      type: String,
      default: "",
    },
    birthLocation: {
      type: String,
      default: "",
    },
    height: {
      type: String,
      default: "",
    },
    education: {
      type: String,
      default: "",
    },
    hobbies: {
      type: String,
      default: "",
    },
    pets: {
      type: String,
      default: "",
    },
    favoritePerfume: {
      type: String,
      default: "",
    },
    profilePic: {
      type: String,
      default: "",
    },
    avatarVersion: {
      type: Number,
      default: 0,
    },
    isEmailVerified: {
      type: Boolean,
      default: false,
    },
    verificationCode: {
      type: String,
    },
    verificationCodeExpiresAt: {
      type: Date,
    },
    passwordResetCode: {
      type: String,
    },
    passwordResetCodeExpiresAt: {
      type: Date,
    },
    // Wrong reset codes entered for the current code; the code is voided at the limit.
    passwordResetAttempts: {
      type: Number,
      default: 0,
    },
    // Bumped on password change/reset: JWTs carrying an older version are rejected.
    tokenVersion: {
      type: Number,
      default: 0,
    },
    // Admin suspension: the account cannot log in or use the API until this date.
    bannedUntil: {
      type: Date,
      default: null,
    },
    banReason: {
      type: String,
      default: "",
      maxlength: 500,
    },
    bannedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    location: {
      type: String,
      default: "",
    },
    isOnboarded: {
      type: Boolean,
      default: false,
    },
    isOnline: {
      type: Boolean,
      default: false,
    },
    lastActiveAt: {
      type: Date,
      default: null,
    },
    accountType: {
      type: String,
      enum: ["standard", "plus", "admin"],
      default: "standard",
    },
    friends: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],
    blockedUsers: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],
    energy: {
      type: Number,
      min: 0,
      max: ENERGY_MAX,
      default: ENERGY_MAX,
    },
    lastEnergyRefill: {
      type: Date,
      default: () => new Date(),
    },
    lastTarotReading: {
      currentSituation: {
        type: String,
        default: "",
      },
      questions: {
        type: [String],
        default: undefined,
      },
      cards: {
        type: [
          {
            name: String,
            reversed: Boolean,
          },
        ],
        default: undefined,
      },
      result: {
        type: mongoose.Schema.Types.Mixed,
        default: null,
      },
      createdAt: {
        type: Date,
        default: null,
      },
    },
    fortuneCookie: {
      message: {
        type: String,
        default: "",
      },
      messageIndex: {
        type: Number,
        default: null,
      },
      openedAt: {
        type: Date,
        default: null,
      },
    },
  },
  { timestamps: true }
);

const stripSensitiveFields = (ret = {}) => {
  delete ret.password;
  delete ret.verificationCode;
  delete ret.verificationCodeExpiresAt;
  delete ret.passwordResetCode;
  delete ret.passwordResetCodeExpiresAt;
  delete ret.passwordResetAttempts;
  delete ret.tokenVersion;
  delete ret.googleId;
  delete ret.hasPassword;
  delete ret.__v;
  return ret;
};

userSchema.set("toJSON", {
  transform: (_doc, ret) => stripSensitiveFields(ret),
});

userSchema.set("toObject", {
  transform: (_doc, ret) => stripSensitiveFields(ret),
});

// One LofiTalk account per Google account; most users have no googleId (partial index).
userSchema.index(
  { googleId: 1 },
  { unique: true, partialFilterExpression: { googleId: { $type: "string" } } }
);

//pre hook to hash password before saving
userSchema.pre("save", async function (next) {
  if (this._skipPasswordHash) {
    return next();
  }

  if (!this.isModified("password")) {
    return next();
  }

  try {
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (error) {
    return next(error);
  }
});

// Uploaded avatars live in their own collection: remove them whenever users are deleted.
// Covers doc.deleteOne(), Model.deleteOne/deleteMany() and findOneAndDelete/findByIdAndDelete().
const deleteAvatarsOf = async (userIds) => {
  const ids = (userIds || []).filter(Boolean);
  if (!ids.length) return;
  await mongoose.model("Avatar").deleteMany({ userId: { $in: ids } });
};

userSchema.post("deleteOne", { document: true, query: false }, async function () {
  await deleteAvatarsOf([this._id]);
});

userSchema.pre(["deleteOne", "deleteMany"], { document: false, query: true }, async function () {
  const users = await this.model.find(this.getFilter()).select("_id").lean();
  this._deletedUserIds = users.map((user) => user._id);
});

userSchema.post(["deleteOne", "deleteMany"], { document: false, query: true }, async function () {
  await deleteAvatarsOf(this._deletedUserIds);
});

userSchema.post("findOneAndDelete", async function (doc) {
  if (doc) await deleteAvatarsOf([doc._id]);
});

userSchema.methods.matchPassword = async function (enteredPassword) {
  const isPasswordCorrect = await bcrypt.compare(
    enteredPassword,
    this.password
  );
  return isPasswordCorrect;
};

const User = mongoose.model("User", userSchema);

export default User;
