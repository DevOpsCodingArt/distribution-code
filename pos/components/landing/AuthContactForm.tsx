"use client";

import { useId, useState, type FormEvent, type ReactElement } from "react";

export function AuthContactForm(): ReactElement {
  const idPrefix = useId();
  const nameId = `${idPrefix}-name`;
  const phoneId = `${idPrefix}-phone`;
  const companyId = `${idPrefix}-company`;
  const messageId = `${idPrefix}-message`;

  const [contactName, setContactName] = useState<string>("");
  const [companyName, setCompanyName] = useState<string>("");
  const [contactPhone, setContactPhone] = useState<string>("");
  const [contactMessage, setContactMessage] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [requestSent, setRequestSent] = useState<boolean>(false);

  async function handleSubmit(e: FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    if (isSubmitting) return;
    setErrorMessage(null);
    setIsSubmitting(true);
    try {
      const response = await fetch("/api/public/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contactName, contactPhone, companyName, contactMessage }),
      });
      const payload = (await response.json()) as { success?: boolean; error?: { message?: string } };
      if (!response.ok || !payload.success) {
        setErrorMessage(payload.error?.message ?? "Could not send request. Please verify all fields.");
        setIsSubmitting(false);
        return;
      }
      setRequestSent(true);
    } catch {
      setErrorMessage("Network error while sending request. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="flex flex-col gap-3.5">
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
          <span className="typo-mono-badge text-info block">EMAIL ADDRESS</span>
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
          Thank you, <strong>{contactName || "Partner"}</strong>! Your workspace
          request has been received. Our team will contact you shortly on{" "}
          <strong>{contactPhone}</strong>.
        </div>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-3">
          {errorMessage && (
            <div role="alert" className="px-3 py-2 rounded-sm border border-destructive bg-destructive/10 text-destructive text-xs font-medium">
              {errorMessage}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label
                htmlFor={nameId}
                className="block typo-caption text-foreground mb-1"
              >
                Your Name
              </label>
              <input
                id={nameId}
                type="text"
                required
                placeholder="Enter full name"
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-sm border border-input bg-input-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
            <div>
              <label
                htmlFor={phoneId}
                className="block typo-caption text-foreground mb-1"
              >
                WhatsApp / Phone
              </label>
              <input
                id={phoneId}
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
            <label
              htmlFor={companyId}
              className="block typo-caption text-foreground mb-1"
            >
              Company / Business Name
            </label>
            <input
              id={companyId}
              type="text"
              required
              placeholder="Enter business name"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-sm border border-input bg-input-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <div>
            <label
              htmlFor={messageId}
              className="block typo-caption text-foreground mb-1"
            >
              Message / Business Details
            </label>
            <textarea
              id={messageId}
              rows={2}
              placeholder="Tell us about your distribution or POS requirements"
              value={contactMessage}
              onChange={(e) => setContactMessage(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-sm border border-input bg-input-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring resize-none"
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="mt-1 w-full py-2.5 px-4 rounded-sm text-sm font-semibold bg-primary hover:bg-primary-hover disabled:opacity-60 text-primary-foreground cursor-pointer transition-colors"
          >
            {isSubmitting ? "Sending Request..." : "Send Workspace Request"}
          </button>
        </form>
      )}
    </div>
  );
}
