"use client";

import { useEffect, useRef, useState, type SyntheticEvent } from "react";
import { safeInternalRedirect } from "../../lib/auth/redirect";
import { getSupabaseBrowserClient } from "../../lib/supabase/client";
import LoadingState from "./LoadingState";

type FrameStatus = "loading" | "slow" | "ready" | "error";

const AUTH_REQUIRED_RESPONSE = "Authentication required.";
const FRAME_ERROR_RESPONSES = new Set([
  "Authentication is unavailable.",
  "Could not load the workspace asset.",
  "Not found.",
]);

export function ProductExperienceFrame({ src, title }: { src: string; title: string }) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const signingOut = useRef(false);
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<FrameStatus>("loading");
  const [transitionMessage, setTransitionMessage] = useState(`Opening ${title}...`);

  useEffect(() => {
    setStatus("loading");
    setTransitionMessage(`Opening ${title}...`);

    const slowTimer = window.setTimeout(() => {
      setStatus((current) => (current === "loading" ? "slow" : current));
    }, 8000);
    const errorTimer = window.setTimeout(() => {
      setStatus((current) => (current === "loading" || current === "slow" ? "error" : current));
    }, 25000);

    return () => {
      window.clearTimeout(slowTimer);
      window.clearTimeout(errorTimer);
    };
  }, [attempt, src, title]);

  useEffect(() => {
    const handleMessage = async (event: MessageEvent) => {
      if (
        event.origin !== window.location.origin ||
        event.source !== iframeRef.current?.contentWindow ||
        event.data?.type !== "langslate:sign-out"
      ) {
        return;
      }
      if (signingOut.current) return;
      signingOut.current = true;
      setTransitionMessage("Signing out securely...");
      setStatus("loading");

      try {
        const supabase = getSupabaseBrowserClient();
        if (supabase) {
          const { error } = await supabase.auth.signOut();
          if (error) throw error;
        }
        window.location.assign("/auth");
      } catch {
        signingOut.current = false;
        setStatus("ready");
        window.alert("Could not sign out. Please try again.");
      }
    };

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, []);

  const handleLoad = (event: SyntheticEvent<HTMLIFrameElement>) => {
    try {
      const responseText = event.currentTarget.contentDocument?.body?.textContent?.trim() ?? "";
      if (responseText === AUTH_REQUIRED_RESPONSE) {
        const returnPath = safeInternalRedirect(
          `${window.location.pathname}${window.location.search}${window.location.hash}`
        );
        setTransitionMessage("Your session needs to be refreshed...");
        setStatus("loading");
        window.location.replace(`/auth?next=${encodeURIComponent(returnPath)}`);
        return;
      }
      if (FRAME_ERROR_RESPONSES.has(responseText)) {
        setStatus("error");
        return;
      }
    } catch {
      // Product frames are same-origin in production. If a browser prevents
      // response inspection, a successful load event still ends the transition.
    }

    setStatus("ready");
  };

  const retry = () => {
    setAttempt((current) => current + 1);
  };

  const isReady = status === "ready";

  return (
    <div className="relative min-h-dvh w-full overflow-hidden bg-[var(--surface)]">
      {!isReady ? (
        <div className="absolute inset-0 z-10 flex min-h-dvh items-center justify-center bg-[var(--surface)] px-5 py-10">
          <div className="w-full max-w-lg">
            {status === "error" ? (
              <div
                className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--glass)] p-6 text-[var(--ink)] backdrop-blur"
                role="alert"
              >
                <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--ink-faint)]">
                  Langslate
                </p>
                <h1 className="mt-3 text-xl font-bold">The workspace did not finish loading.</h1>
                <p className="mt-2 text-sm leading-6 text-[var(--ink-muted)]">
                  Check your connection and try again. If your session expired, you will be returned to sign in.
                </p>
                <button
                  type="button"
                  onClick={retry}
                  className="mt-5 rounded-full bg-[var(--accent)] px-5 py-2.5 text-sm font-bold text-white"
                >
                  Try again
                </button>
              </div>
            ) : (
              <LoadingState
                message={transitionMessage}
                detail={
                  status === "slow"
                    ? "This is taking longer than usual. We will show a retry option if the workspace cannot finish loading."
                    : "Your protected workspace is being prepared."
                }
              />
            )}
          </div>
        </div>
      ) : null}
      <iframe
        key={`${src}:${attempt}`}
        ref={iframeRef}
        title={title}
        src={src}
        onLoad={handleLoad}
        onError={() => setStatus("error")}
        className={`product-experience-frame transition-opacity duration-200 ${isReady ? "opacity-100" : "pointer-events-none opacity-0"}`}
        allow="fullscreen; microphone"
        referrerPolicy="strict-origin-when-cross-origin"
        aria-hidden={!isReady}
      />
    </div>
  );
}
