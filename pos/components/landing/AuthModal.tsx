"use client";

import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type ReactElement,
} from "react";
import { AuthContactForm } from "./AuthContactForm";
import { AuthLoginForm } from "./AuthLoginForm";
import { AuthModalSidebar } from "./AuthModalSidebar";

export type AuthMode = "login" | "contact";

interface AuthModalProps {
  isOpen: boolean;
  initialMode?: AuthMode;
  onClose: () => void;
}

function AuthModalContent({
  initialMode,
  onClose,
}: {
  initialMode: AuthMode;
  onClose: () => void;
}): ReactElement {
  const [mode, setMode] = useState<AuthMode>(initialMode);

  return (
    <div className="w-full bg-card text-card-foreground border border-border rounded-lg overflow-hidden grid grid-cols-1 md:grid-cols-12 shadow-2xl">
      <AuthModalSidebar mode={mode} />

      <section className="md:col-span-7 p-6 sm:p-8 flex flex-col justify-between bg-card">
        <div className="flex items-start justify-between gap-3 mb-5">
          <div>
            <h2 id="saas-auth-heading" className="typo-h1 text-foreground">
              {mode === "login" ? "Welcome back" : "Contact Us for Workspace"}
            </h2>
            <p className="text-xs text-muted-foreground mt-1">
              {mode === "login"
                ? "Enter your credentials to continue to your workspace."
                : "Send us a message or contact us directly on WhatsApp or Email."}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close authentication dialog"
            className="w-8 h-8 shrink-0 rounded-sm border border-border bg-card-subtle hover:bg-card-hover text-muted-foreground hover:text-foreground flex items-center justify-center cursor-pointer transition-colors"
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 14 14"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            >
              <path d="M1 1l12 12M13 1L1 13" />
            </svg>
          </button>
        </div>

        {mode === "login" ? (
          <AuthLoginForm onSuccess={onClose} />
        ) : (
          <AuthContactForm />
        )}

        <div className="mt-5 pt-4 border-t border-border text-center text-xs text-muted-foreground">
          {mode === "login" ? (
            <>
              Need a workspace for your business?{" "}
              <button
                type="button"
                onClick={() => setMode("contact")}
                className="font-semibold text-primary hover:underline cursor-pointer"
              >
                Create workspace / Contact us
              </button>
            </>
          ) : (
            <>
              Already have an account?{" "}
              <button
                type="button"
                onClick={() => setMode("login")}
                className="font-semibold text-primary hover:underline cursor-pointer"
              >
                Back to Sign In
              </button>
            </>
          )}
        </div>
      </section>
    </div>
  );
}

export function AuthModal({
  isOpen,
  initialMode = "login",
  onClose,
}: AuthModalProps): ReactElement {
  const dialogRef = useRef<HTMLDialogElement>(null);

  const handleBackdropClose = useEffectEvent(() => {
    onClose();
  });

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    function handleBackdropClick(e: MouseEvent): void {
      if (e.target === dialog) {
        handleBackdropClose();
      }
    }

    if (isOpen && !dialog.open) {
      dialog.showModal();
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }

    dialog.addEventListener("click", handleBackdropClick);
    return () => dialog.removeEventListener("click", handleBackdropClick);
  }, [isOpen]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="saas-auth-heading"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-3xl bg-transparent p-0 border-0 backdrop:bg-sidebar/75"
    >
      {isOpen && (
        <AuthModalContent
          key={initialMode}
          initialMode={initialMode}
          onClose={onClose}
        />
      )}
    </dialog>
  );
}
