import { after, before, beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { api, createUser, startTestServer, uniqueEmail } from "./helpers.js";

// The Google round trip (code exchange + ID token check) is replaced by a fake verifier:
// a "code" here is a JSON-encoded ID token payload, "bad" simulates a rejected code.
let ctx;
let call;
let User;
let setVerifier;
let GoogleAuthError;

const XHR = { "X-Requested-With": "XmlHttpRequest" };
const code = (payload) => JSON.stringify(payload);
const googleLogin = (payload, headers = XHR) =>
  call("POST", "/api/auth/google", { body: { code: code(payload) }, headers });

before(async () => {
  process.env.GOOGLE_CLIENT_ID = "test-client.apps.googleusercontent.com";
  process.env.GOOGLE_CLIENT_SECRET = "test-secret";
  ctx = await startTestServer("lofitalk-test-google");
  call = api(ctx.baseUrl);
  ({ default: User } = await import("../src/models/User.js"));
  const lib = await import("../src/lib/googleAuth.js");
  setVerifier = lib.setGoogleVerifierForTests;
  GoogleAuthError = lib.GoogleAuthError;
});

beforeEach(() => {
  setVerifier(async (raw) => {
    if (raw.startsWith("bad")) throw new GoogleAuthError("invalid_grant");
    return JSON.parse(raw);
  });
});

after(async () => {
  setVerifier();
  delete process.env.GOOGLE_CLIENT_ID;
  delete process.env.GOOGLE_CLIENT_SECRET;
  await ctx?.close();
});

describe("Google sign-in", () => {
  test("config exposes only the public client ID", async () => {
    const res = await call("GET", "/api/auth/google/config");
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, { enabled: true, clientId: "test-client.apps.googleusercontent.com" });
  });

  test("creates a verified account without a usable password and logs in", async () => {
    const email = uniqueEmail("g-new");
    const res = await googleLogin({ sub: "g-1", email: email.toUpperCase(), email_verified: true, name: "Gia Bao" });
    assert.equal(res.status, 201);
    assert.equal(res.body.created, true);
    assert.ok(res.cookie);
    assert.equal(res.body.user.email, email);
    assert.equal(res.body.user.isOnboarded, false);
    assert.equal(res.body.user.googleId, undefined);

    const stored = await User.findOne({ email });
    assert.equal(stored.googleId, "g-1");
    assert.equal(stored.hasPassword, false);
    assert.equal(stored.isEmailVerified, true);
    assert.equal(stored.fullName, "Gia Bao");

    const me = await call("GET", "/api/auth/me", { cookie: res.cookie });
    assert.equal(me.status, 200);
    assert.equal(me.body.user.hasPassword, false);
    assert.equal(me.body.user.googleId, undefined);

    // Same Google account again: same user, 200.
    const again = await googleLogin({ sub: "g-1", email, email_verified: true });
    assert.equal(again.status, 200);
    assert.equal(again.body.created, false);
    assert.equal(again.body.user._id, res.body.user._id);

    // Password login explains that the account uses Google.
    const pw = await call("POST", "/api/auth/login", { body: { email, password: "whatever123" } });
    assert.equal(pw.status, 401);
    assert.equal(pw.body.code, "GOOGLE_ACCOUNT");
  });

  test("links an existing email account and keeps its password", async () => {
    const email = uniqueEmail("g-link");
    const existing = await createUser({ email, password: "Password123" });
    const res = await googleLogin({ sub: "g-2", email, email_verified: true });
    assert.equal(res.status, 200);
    assert.equal(res.body.user._id, existing._id.toString());

    const stored = await User.findById(existing._id);
    assert.equal(stored.googleId, "g-2");
    assert.equal(stored.hasPassword, true);
    const pw = await call("POST", "/api/auth/login", { body: { email, password: "Password123" } });
    assert.equal(pw.status, 200);

    // Another Google account with the same email cannot take it over.
    const other = await googleLogin({ sub: "g-other", email, email_verified: true });
    assert.equal(other.status, 409);
  });

  test("rejects unverified emails, bad codes, missing header and banned users", async () => {
    const unverified = await googleLogin({ sub: "g-3", email: uniqueEmail("g-unv"), email_verified: false });
    assert.equal(unverified.status, 400);
    assert.equal(unverified.body.code, "GOOGLE_EMAIL_UNVERIFIED");

    const bad = await call("POST", "/api/auth/google", { body: { code: "bad-code-123" }, headers: XHR });
    assert.equal(bad.status, 401);
    assert.equal(bad.body.code, "GOOGLE_AUTH_FAILED");

    const noHeader = await googleLogin({ sub: "g-4", email: uniqueEmail("g-csrf"), email_verified: true }, {});
    assert.equal(noHeader.status, 400);

    const invalid = await call("POST", "/api/auth/google", { body: { code: { $ne: 1 } }, headers: XHR });
    assert.equal(invalid.status, 400);

    const email = uniqueEmail("g-ban");
    await createUser({ email, googleId: "g-5", bannedUntil: new Date("9999-12-31") });
    const banned = await googleLogin({ sub: "g-5", email, email_verified: true });
    assert.equal(banned.status, 403);
    assert.equal(banned.body.code, "ACCOUNT_SUSPENDED");
    assert.equal(banned.cookie, "");
  });

  test("Google-only accounts set a password and delete the account via Google confirmation", async () => {
    const email = uniqueEmail("g-pw");
    const first = await googleLogin({ sub: "g-6", email, email_verified: true });
    const cookie = first.cookie;

    const noConfirm = await call("PUT", "/api/auth/password", { cookie, body: { newPassword: "NewPassword1" } });
    assert.equal(noConfirm.status, 400);
    assert.equal(noConfirm.body.code, "GOOGLE_CONFIRMATION_REQUIRED");

    const wrongAccount = await call("PUT", "/api/auth/password", {
      cookie,
      body: { newPassword: "NewPassword1", googleCode: code({ sub: "someone-else", email, email_verified: true }) },
    });
    assert.equal(wrongAccount.status, 400);

    const set = await call("PUT", "/api/auth/password", {
      cookie,
      body: { newPassword: "NewPassword1", googleCode: code({ sub: "g-6", email, email_verified: true }) },
    });
    assert.equal(set.status, 200);
    assert.equal((await User.findOne({ email })).hasPassword, true);
    const pw = await call("POST", "/api/auth/login", { body: { email, password: "NewPassword1" } });
    assert.equal(pw.status, 200);

    // A second Google-only account deletes itself with a Google confirmation.
    const email2 = uniqueEmail("g-del");
    const second = await googleLogin({ sub: "g-7", email: email2, email_verified: true });
    const refused = await call("DELETE", "/api/users/me", { cookie: second.cookie, body: { password: "guess12345" } });
    assert.equal(refused.status, 400);
    const deleted = await call("DELETE", "/api/users/me", {
      cookie: second.cookie,
      body: { googleCode: code({ sub: "g-7", email: email2, email_verified: true }) },
    });
    assert.equal(deleted.status, 200);
    assert.equal(await User.exists({ email: email2 }), null);
  });

  test("disabled when the keys are missing", async () => {
    const saved = process.env.GOOGLE_CLIENT_SECRET;
    delete process.env.GOOGLE_CLIENT_SECRET;
    try {
      const config = await call("GET", "/api/auth/google/config");
      assert.deepEqual(config.body, { enabled: false });
      const res = await googleLogin({ sub: "g-8", email: uniqueEmail("g-off"), email_verified: true });
      assert.equal(res.status, 503);
    } finally {
      process.env.GOOGLE_CLIENT_SECRET = saved;
    }
  });
});
