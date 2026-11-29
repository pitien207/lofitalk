import { useCallback, useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getGoogleAuthConfig } from "../lib/api";
import { isGoogleScriptLoaded, loadGoogleScript, requestGoogleCode } from "../lib/googleAuth";

// Whether "Sign in with Google" is configured on the server, plus a requestCode() that opens
// Google's popup. The GIS script is preloaded (when `preload`) so requestCode() can run
// inside the click.
const useGoogleAuth = ({ preload = true } = {}) => {
  const { data } = useQuery({
    queryKey: ["googleAuthConfig"],
    queryFn: getGoogleAuthConfig,
    staleTime: Infinity,
    retry: 1,
  });
  const clientId = data?.enabled ? data.clientId : "";
  const enabled = Boolean(clientId);
  const [ready, setReady] = useState(isGoogleScriptLoaded);

  useEffect(() => {
    if (!enabled || !preload) return undefined;
    let alive = true;
    loadGoogleScript()
      .then(() => alive && setReady(true))
      .catch((error) => console.warn(error.message));
    return () => {
      alive = false;
    };
  }, [enabled, preload]);

  const requestCode = useCallback(
    (options) => requestGoogleCode(clientId, options),
    [clientId]
  );

  return { enabled, ready: enabled && ready, requestCode };
};

export default useGoogleAuth;
