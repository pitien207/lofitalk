// Suspended accounts get the end date and the admin's reason; other errors show the server text.
export const describeLoginError = (error, t, fallback = "Login failed") => {
  const data = error?.response?.data;
  if (data?.code === "ACCOUNT_SUSPENDED") {
    const base = data.permanent
      ? t("suspension.permanent")
      : t("suspension.message", { date: new Date(data.bannedUntil).toLocaleString() });
    return data.reason ? `${base} ${t("suspension.reason", { reason: data.reason })}` : base;
  }
  return data?.message || error?.message || fallback;
};

// Message for a failed Google popup / sign-in; null when the user simply closed the window.
export const describeGoogleError = (error, t) => {
  if (error?.reason === "cancelled") return null;
  if (error?.reason === "popup_blocked") return t("auth.googlePopupBlocked");
  if (error?.reason === "failed") return t("auth.googleError");
  return describeLoginError(error, t, t("auth.googleError"));
};
