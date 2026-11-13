"use client";

import { useEffect, useState, type FormEvent, type ReactElement } from "react";

export type AuthMode = "login" | "contact";

interface AuthModalProps {
  isOpen: boolean;
  initialMode?: AuthMode;
  onClose: () => void;
}

export function AuthModal({
  isOpen,
  initialMode = "login",
  onClose,
}: AuthModalProps): ReactElement | null {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [identifier, setIdentifier] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [rememberTerminal, setRememberTerminal] = useState<boolean>(true);

  // Contact Us Form State
  const [contactName, setContactName] = useState<string>("");
  const [companyName, setCompanyName] = useState<string>("");
  const [contactPhone, setContactPhone] = useState<string>("");
  const [contactMessage, setContactMessage] = useState<string>("");
  const [requestSent, setRequestSent] = useState<boolean>(false);

  useEffect(() => {
    setMode(initialMode);
    setRequestSent(false);
  }, [initialMode, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    function handleKeyDown(e: KeyboardEvent): void {
      if (e.key === "Escape") {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  function handleLoginSubmit(e: FormEvent<HTMLFormElement>): void {
    e.preventDefault();
    onClose();
  }

  function handleContactSubmit(e: FormEvent<HTMLFormElement>): void {
    e.preventDefault();
    setRequestSent(true);
  }

  return (
    /* Backdrop Overlay: Clicking outside closes the modal */
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="saas-auth-heading"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-sidebar/75 transition-opacity"
    >
      {/* Modal Container */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl bg-card text-card-foreground border border-border rounded-lg overflow-hidden grid grid-cols-1 md:grid-cols-12 shadow-2xl"
      >
        {/* ================================================================
         * LEFT 5 COLUMNS: SOFTWARE NAVY BRAND & DIRECT CONTACT CHANNELS
         * ================================================================ */}
        <aside className="hidden md:flex md:col-span-5 bg-sidebar text-sidebar-foreground border-r border-sidebar-border p-7 flex-col justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-xs bg-primary text-primary-foreground flex items-center justify-center font-bold text-xs">
                N
              </div>
              <span className="font-semibold text-sm tracking-tight text-sidebar-foreground">
                NexaPOS Cloud
              </span>
            </div>

            <h3 className="typo-h1 text-sidebar-foreground mt-6">
              {mode === "login"
                ? "Sign in to your workspace."
                : "Get your workspace provisioned."}
            </h3>

            <p className="text-xs text-sidebar-muted leading-relaxed mt-3">
              {mode === "login"
                ? "Use your assigned staff credentials, customer account, or organization login to access your dashboard."
                : "Reach out to our onboarding team via WhatsApp, email, or the contact form to set up your custom organization workspace."}
            </p>

            {/* Direct WhatsApp & Email Cards (Highlighted in Contact Mode) */}
            {mode === "contact" && (
              <div className="mt-6 flex flex-col gap-2.5">
                <a
                  href="https://wa.me/923001234567"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-3 rounded-sm bg-sidebar-accent hover:border-primary border border-sidebar-border flex items-center justify-between transition-colors"
                >
                  <div>
                    <div className="text-[11px] font-mono text-success font-semibold">
                      WHATSAPP ONBOARDING
                    </div>
                    <div className="text-xs font-semibold text-sidebar-foreground mt-0.5 font-mono">
                      +92 300 1234567
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-primary">
                    Chat →
                  </span>
                </a>

                <a
                  href="mailto:support@nexapos.cloud"
                  className="p-3 rounded-sm bg-sidebar-accent hover:border-primary border border-sidebar-border flex items-center justify-between transition-colors"
                >
                  <div>
                    <div className="text-[11px] font-mono text-info font-semibold">
                      DIRECT EMAIL
                    </div>
                    <div className="text-xs font-semibold text-sidebar-foreground mt-0.5 font-mono">
                      support@nexapos.cloud
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-primary">
                    Email →
                  </span>
                </a>
              </div>
            )}
          </div>
        </aside>

        {/* ================================================================
         * RIGHT 7 COLUMNS: SIGN IN OR CONTACT US FOR WORKSPACE
         * ================================================================ */}
        <section className="md:col-span-7 p-6 sm:p-8 flex flex-col justify-between bg-card">
          {/* Top Heading + Close Button */}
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

          {/* LOGIN VIEW */}
          {mode === "login" ? (
            <form onSubmit={handleLoginSubmit} className="flex flex-col gap-4">
              <div>
                <label className="block typo-caption text-foreground mb-1.5">
                  Email, Phone, or Staff ID
                </label>
                <input
                  type="text"
                  required
                  placeholder="Enter email or phone"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-sm border border-input bg-input-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>

              <div>
                <label className="block typo-caption text-foreground mb-1.5">
                  Password / PIN
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    placeholder="Enter password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full pl-3.5 pr-10 py-2.5 text-sm rounded-sm border border-input bg-input-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute inset-y-0 right-0 flex items-center pr-3 text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? (
                      /* Eye-off icon */
                      <svg
                        className="w-4 h-4"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth={2}
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l18 18"
                        />
                      </svg>
                    ) : (
                      /* Eye icon */
                      <svg
                        className="w-4 h-4"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth={2}
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                        />
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                        />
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
                  className="text-primary font-medium hover:underline cursor-pointer"
                >
                  Forgot password?
                </button>
              </div>

              <button
                type="submit"
                className="mt-1 w-full py-2.5 px-4 rounded-sm text-sm font-semibold bg-primary hover:bg-primary-hover text-primary-foreground cursor-pointer transition-colors"
              >
                Sign In
              </button>
            </form>
          ) : (
            /* CONTACT US + WHATSAPP & EMAIL VIEW */
            <div className="flex flex-col gap-3.5">
              {/* Direct WhatsApp & Email Strip Inside Form Column */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-3 rounded-sm bg-card-subtle border border-border">
                <div>
                  <span className="typo-mono-badge text-success block">
                    WHATSAPP NUMBER
                  </span>
                  <a
                    href="https://wa.me/923001234567"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-mono text-xs font-semibold text-foreground hover:text-primary"
                  >
                    +92 300 1234567
                  </a>
                </div>
                <div>
                  <span className="typo-mono-badge text-info block">
                    EMAIL ADDRESS
                  </span>
                  <a
                    href="mailto:support@nexapos.cloud"
                    className="font-mono text-xs font-semibold text-foreground hover:text-primary"
                  >
                    support@nexapos.cloud
                  </a>
                </div>
              </div>

              {requestSent ? (
                <div className="p-4 rounded-sm bg-success-subtle text-success border border-success-border text-xs font-medium leading-relaxed">
                  Thank you, <strong>{contactName || "Partner"}</strong>! Your
                  workspace request has been received. Our team will contact you
                  shortly on <strong>{contactPhone}</strong>.
                </div>
              ) : (
                <form
                  onSubmit={handleContactSubmit}
                  className="flex flex-col gap-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block typo-caption text-foreground mb-1">
                        Your Name
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="Enter full name"
                        value={contactName}
                        onChange={(e) => setContactName(e.target.value)}
                        className="w-full px-3 py-2 text-sm rounded-sm border border-input bg-input-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                      />
                    </div>
                    <div>
                      <label className="block typo-caption text-foreground mb-1">
                        WhatsApp / Phone
                      </label>
                      <input
                        type="tel"
                        required
                        placeholder="Enter phone number"
                        value={contactPhone}
                        onChange={(e) => setContactPhone(e.target.value)}
                        className="w-full px-3 py-2 text-sm rounded-sm border border-input bg-input-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block typo-caption text-foreground mb-1">
                      Company / Business Name
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Enter business name"
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-sm border border-input bg-input-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                  </div>

                  <div>
                    <label className="block typo-caption text-foreground mb-1">
                      Message / Business Details
                    </label>
                    <textarea
                      rows={2}
                      placeholder="Tell us about your distribution or POS requirements"
                      value={contactMessage}
                      onChange={(e) => setContactMessage(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-sm border border-input bg-input-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring resize-none"
                    />
                  </div>

                  <button
                    type="submit"
                    className="mt-1 w-full py-2.5 px-4 rounded-sm text-sm font-semibold bg-primary hover:bg-primary-hover text-primary-foreground cursor-pointer transition-colors"
                  >
                    Send Workspace Request
                  </button>
                </form>
              )}
            </div>
          )}

          {/* Bottom Mode Switch Link */}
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
    </div>
  );
}
