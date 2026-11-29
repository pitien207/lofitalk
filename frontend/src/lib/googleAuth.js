// Google Identity Services (GIS) "code client" in popup mode: Google's own window asks the
// user to pick an account, then hands us a one-time authorization code that the backend
// exchanges and verifies (POST /api/auth/google). Nothing Google-related is stored here.
const GSI_SRC = "https://accounts.google.com/gsi/client";

let scriptPromise = null;

export const isGoogleScriptLoaded = () => Boolean(window.google?.accounts?.oauth2);

export const loadGoogleScript = () => {
  if (isGoogleScriptLoaded()) return Promise.resolve();
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = GSI_SRC;
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => {
        scriptPromise = null; // allow a retry (e.g. after going back online)
        script.remove();
        reject(new Error("Could not load Google sign-in"));
      };
      document.head.appendChild(script);
    });
  }
  return scriptPromise;
};

// error.reason: "cancelled" (window closed / access denied), "popup_blocked" or "failed".
const googleError = (reason, message) => Object.assign(new Error(message || reason), { reason });

// Opens Google's popup and resolves with the authorization code. Call it directly from a
// click/submit handler (before any await) or the browser blocks the popup.
export const requestGoogleCode = (clientId, { loginHint } = {}) =>
  new Promise((resolve, reject) => {
    const oauth2 = window.google?.accounts?.oauth2;
    if (!oauth2 || !clientId) {
      reject(googleError("failed", "Google sign-in is not ready"));
      return;
    }
    const client = oauth2.initCodeClient({
      client_id: clientId,
      scope: "openid email profile",
      ux_mode: "popup",
      select_account: true,
      ...(loginHint ? { login_hint: loginHint } : {}),
      callback: (response) => {
        if (response?.code) resolve(response.code);
        else if (response?.error === "access_denied") reject(googleError("cancelled"));
        else reject(googleError("failed", response?.error_description || response?.error));
      },
      error_callback: (error) => {
        if (error?.type === "popup_closed") reject(googleError("cancelled"));
        else if (error?.type === "popup_failed_to_open") reject(googleError("popup_blocked"));
        else reject(googleError("failed", error?.message || error?.type));
      },
    });
    client.requestCode();
  });
