"use client";

import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent, type ReactElement } from "react";

interface AuthLoginFormProps {
  onSuccess?: () => void;
}

interface LoginApiResponse {
  success: boolean;
  data: { homeRoute: string } | null;
  error: { code: string; message: string } | null;
}

const DEV_QUICK_ROLES: readonly { label: string; email: string }[] = [
  { label: "Owner CEO", email: "owner@almeezan.test" },
  { label: "POS Cashier", email: "pos@almeezan.test" },
  { label: "B2B Retailer", email: "retailer@almeezan.test" },
  { label: "Super Admin", email: "superadmin@nexapos.test" },
];
const DEV_DEMO_PASS = "DemoPass#2026";

export function AuthLoginForm({ onSuccess }: AuthLoginFormProps): ReactElement {
  const router = useRouter();
  const idPrefix = useId();
  const identifierId = `${idPrefix}-identifier`;
  const passwordId = `${idPrefix}-password`;

  const [identifier, setIdentifier] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [rememberTerminal, setRememberTerminal] = useState<boolean>(true);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [forgotMode, setForgotMode] = useState<boolean>(false);
  const [resetMessage, setResetMessage] = useState<string | null>(null);

  async function handleForgotSubmit(e: FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    if (isSubmitting) return;
    setErrorMessage(null);
    setResetMessage(null);
    setIsSubmitting(true);
    try {
      const response = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier }),
      });
      const payload = (await response.json()) as {
        success?: boolean;
        data?: { message?: string };
        error?: { message?: string };
      };
      if (!response.ok || !payload.success) {
        setErrorMessage(payload.error?.message ?? "Unable to send reset request.");
      } else {
        setResetMessage(
          payload.data?.message ??
            "Password reset request recorded for your administrator."
        );
      }
    } catch {
      setErrorMessage("Network error while sending reset request.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    if (isSubmitting) return;

    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier, password, rememberTerminal }),
      });

      const payload = (await response.json()) as LoginApiResponse;
      if (!response.ok || !payload.success || !payload.data?.homeRoute) {
        setErrorMessage(
          payload.error?.message ?? "Invalid credentials or inactive account."
        );
        setIsSubmitting(false);
        return;
      }

      if (payload.data.homeRoute === "/") {
        onSuccess?.();
        router.refresh();
        setIsSubmitting(false);
        return;
      }

      router.push(payload.data.homeRoute);
    } catch {
      setErrorMessage("Network error while signing in. Please try again.");
      setIsSubmitting(false);
    }
  }

  if (forgotMode) {
    return (
      <form onSubmit={handleForgotSubmit} className="flex flex-col gap-4">
        {errorMessage ? (
          <div
            role="alert"
            className="px-3 py-2 rounded-lg border border-destructive-border bg-destructive-subtle text-destructive text-xs font-medium"
          >
            {errorMessage}
          </div>
        ) : null}
        {resetMessage ? (
          <div
            role="status"
            className="px-3 py-2.5 rounded-lg border border-success-border bg-success-subtle text-success text-xs font-medium"
          >
            {resetMessage}
          </div>
        ) : null}
        <div>
          <label
            htmlFor={identifierId}
            className="block typo-caption text-foreground mb-1.5"
          >
            Email, Phone, or Staff ID
          </label>
          <input
            id={identifierId}
            type="text"
            required
            placeholder="Enter email, phone, or Staff ID"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            className="min-h-11 w-full px-3.5 py-2.5 text-sm rounded-lg border border-input bg-input-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>
        <button
          type="submit"
          disabled={isSubmitting || identifier.trim().length < 2}
          className="min-h-11 w-full py-2.5 px-4 rounded-lg text-sm font-semibold bg-primary hover:bg-primary-hover disabled:opacity-60 text-primary-foreground cursor-pointer transition-colors"
        >
          {isSubmitting ? "Submitting..." : "Notify Admin for Password Reset"}
        </button>
        <button
          type="button"
          onClick={() => {
            setForgotMode(false);
            setErrorMessage(null);
            setResetMessage(null);
          }}
          className="text-xs font-medium text-primary hover:underline text-left cursor-pointer"
        >
          Back to Sign In
        </button>
      </form>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      {errorMessage ? (
        <div
          role="alert"
          className="px-3 py-2 rounded-lg border border-destructive-border bg-destructive-subtle text-destructive text-xs font-medium"
        >
          {errorMessage}
        </div>
      ) : null}

      <div>
        <label
          htmlFor={identifierId}
          className="block typo-caption text-foreground mb-1.5"
        >
          Email, Phone, or Staff ID
        </label>
        <input
          id={identifierId}
          type="text"
          required
          autoComplete="username"
          placeholder="Enter email, phone, or Staff ID"
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value)}
          className="min-h-11 w-full px-3.5 py-2.5 text-sm rounded-lg border border-input bg-input-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
        />
      </div>

      <div>
        <label
          htmlFor={passwordId}
          className="block typo-caption text-foreground mb-1.5"
        >
          Password / PIN
        </label>
        <div className="relative">
          <input
            id={passwordId}
            type={showPassword ? "text" : "password"}
            required
            autoComplete="current-password"
            placeholder="Enter password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="min-h-11 w-full pl-3.5 pr-11 py-2.5 text-sm rounded-lg border border-input bg-input-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            className="absolute inset-y-0 right-0 flex items-center px-3 text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
            aria-label={showPassword ? "Hide password" : "Show password"}
          >
            {showPassword ? (
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l18 18" />
              </svg>
            ) : (
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
              </svg>
            )}
          </button>
        </div>
      </div>

      <div className="flex items-center justify-between text-xs pt-0.5">
        <label className="inline-flex items-center gap-2 text-muted-foreground cursor-pointer">
          <input
            type="checkbox"
            checked={rememberTerminal}
            onChange={(e) => setRememberTerminal(e.target.checked)}
            className="rounded-xs accent-primary"
          />
          <span>Remember this device</span>
        </label>
        <button
          type="button"
          onClick={() => {
            setErrorMessage(null);
            setResetMessage(null);
            setForgotMode(true);
          }}
          className="text-primary font-medium hover:underline cursor-pointer"
        >
          Forgot password?
        </button>
      </div>

      <button
        type="submit"
        disabled={isSubmitting}
        className="mt-1 min-h-11 w-full py-2.5 px-4 rounded-xl text-sm font-semibold bg-primary hover:bg-primary-hover disabled:opacity-60 text-primary-foreground shadow-card cursor-pointer transition-colors"
      >
        {isSubmitting ? "Signing in..." : "Sign In"}
      </button>

      {process.env.NODE_ENV === "development" ? (
        <div className="mt-1 rounded-xl border border-border bg-surface-recessed p-3">
          <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-muted-foreground mb-2">
            Dev Quick-Fill (Stripped in Production)
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            {DEV_QUICK_ROLES.map((role) => (
              <button
                key={role.email}
                type="button"
                onClick={() => {
                  setIdentifier(role.email);
                  setPassword(DEV_DEMO_PASS);
                  setErrorMessage(null);
                }}
                className="rounded-lg border border-border bg-card px-2.5 py-1.5 text-left text-[11px] font-semibold text-ink-secondary hover:border-primary hover:text-primary cursor-pointer transition-colors"
              >
                {role.label}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </form>
  );
}
