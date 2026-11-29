import { OAuth2Client } from "google-auth-library";

// "Sign in with Google" (web): the browser opens Google's popup with the Google Identity
// Services code client and sends the one-time authorization code here. The server swaps it
// for tokens with the client secret (redirect_uri "postmessage" = popup mode) and verifies
// the ID token (signature, issuer, audience = our client ID, expiry).
// Both GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET empty = feature off.

const clientId = () => (process.env.GOOGLE_CLIENT_ID || "").trim();
const clientSecret = () => (process.env.GOOGLE_CLIENT_SECRET || "").trim();

export const isGoogleAuthEnabled = () => Boolean(clientId() && clientSecret());

// The client ID is public (it is embedded in every Google sign-in page); the secret is not.
export const getGooglePublicConfig = () =>
  isGoogleAuthEnabled() ? { enabled: true, clientId: clientId() } : { enabled: false };

export class GoogleAuthError extends Error {}

let oauthClient = null;
let oauthClientKey = "";
const getClient = () => {
  const key = `${clientId()}|${clientSecret()}`;
  if (!oauthClient || oauthClientKey !== key) {
    oauthClient = new OAuth2Client({
      clientId: clientId(),
      clientSecret: clientSecret(),
      redirectUri: "postmessage",
    });
    oauthClientKey = key;
  }
  return oauthClient;
};

const defaultVerifier = async (code) => {
  const client = getClient();
  let tokens;
  try {
    ({ tokens } = await client.getToken(code));
  } catch (error) {
    // invalid_grant = expired, reused or forged code.
    throw new GoogleAuthError(error?.response?.data?.error || error?.message || "code exchange failed");
  }
  if (!tokens?.id_token) throw new GoogleAuthError("no id_token in token response");

  let ticket;
  try {
    ticket = await client.verifyIdToken({ idToken: tokens.id_token, audience: clientId() });
  } catch (error) {
    throw new GoogleAuthError(error?.message || "invalid id_token");
  }
  return ticket.getPayload();
};

let verifier = defaultVerifier;

// Tests replace the Google round trip with a fake; pass nothing to restore the real one.
export const setGoogleVerifierForTests = (fn) => {
  verifier = fn || defaultVerifier;
};

// Returns { googleId, email, emailVerified, name, picture } or throws GoogleAuthError.
export const verifyGoogleCode = async (code) => {
  const payload = await verifier(code);
  if (!payload?.sub) throw new GoogleAuthError("id_token without subject");
  return {
    googleId: String(payload.sub),
    email: typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "",
    emailVerified: payload.email_verified === true || payload.email_verified === "true",
    name: typeof payload.name === "string" ? payload.name.trim() : "",
    picture: typeof payload.picture === "string" ? payload.picture : "",
  };
};

// Re-confirms the signed-in user with Google (instead of a password) for accounts created
// with Google. Returns true only when the code belongs to the Google account linked to `user`.
export const confirmWithGoogle = async (user, code) => {
  if (!isGoogleAuthEnabled() || !user?.googleId || !code) return false;
  try {
    const profile = await verifyGoogleCode(String(code));
    return profile.googleId === user.googleId;
  } catch (error) {
    console.warn("Google re-confirmation failed:", error?.message || error);
    return false;
  }
};
