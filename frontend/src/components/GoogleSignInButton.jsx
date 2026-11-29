import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { googleLogin } from "../lib/api";
import useGoogleAuth from "../hooks/useGoogleAuth";
import { useTranslation } from "../languages/useTranslation";
import { describeGoogleError } from "../utils/authErrors";

// Google's multicolour "G" mark (unchanged colours, as required by Google's branding rules).
export const GoogleLogo = ({ className = "size-5" }) => (
  <svg className={className} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
    <path
      fill="#EA4335"
      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
    />
    <path
      fill="#4285F4"
      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
    />
    <path
      fill="#FBBC05"
      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
    />
    <path
      fill="#34A853"
      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
    />
  </svg>
);

// Outlined button in the app's style; shown only when the server has Google keys.
const googleButtonClass =
  "btn w-full gap-3 bg-base-100 border-base-content/20 hover:bg-base-200 hover:border-base-content/40 font-medium normal-case";

// "or" divider + "Continue with Google" for the login and signup pages. A successful sign-in
// refreshes authUser, so the router moves on to onboarding (new account) or home.
const GoogleSignInButton = () => {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { enabled, ready, requestCode } = useGoogleAuth();
  const [waitingForPopup, setWaitingForPopup] = useState(false);
  const [errorText, setErrorText] = useState("");

  const { mutate, isPending } = useMutation({
    mutationFn: googleLogin,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["authUser"] }),
    onError: (error) => setErrorText(describeGoogleError(error, t) || ""),
  });

  if (!enabled) return null;

  const busy = waitingForPopup || isPending;

  const handleClick = () => {
    setErrorText("");
    setWaitingForPopup(true);
    requestCode()
      .then((code) => mutate(code))
      .catch((error) => setErrorText(describeGoogleError(error, t) || ""))
      .finally(() => setWaitingForPopup(false));
  };

  return (
    <div className="space-y-3">
      <div className="divider my-1 text-xs uppercase tracking-wider opacity-60">
        {t("auth.orDivider")}
      </div>

      {errorText && (
        <div className="alert alert-error text-sm py-2" role="alert">
          <span>{errorText}</span>
        </div>
      )}

      <button
        type="button"
        className={googleButtonClass}
        onClick={handleClick}
        disabled={!ready || busy}
        aria-busy={busy}
      >
        {busy ? (
          <span className="loading loading-spinner loading-xs" aria-hidden="true"></span>
        ) : (
          <GoogleLogo />
        )}
        {busy ? t("auth.googleConnecting") : t("auth.continueWithGoogle")}
      </button>
    </div>
  );
};

export default GoogleSignInButton;
