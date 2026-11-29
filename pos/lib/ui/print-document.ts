import { printReceiptNativeIfAvailable } from "@/lib/native/native-bridge";

export type PrintPagePreset = "A4_PORTRAIT" | "THERMAL_80MM";

const PRINT_IFRAME_ID = "nexa-pos-print-frame";

function buildPageRule(preset: PrintPagePreset): string {
  if (preset === "THERMAL_80MM") {
    return [
      "@page { size: 80mm auto; margin: 2mm; }",
      ".pos-print-80mm { width: 76mm !important; max-width: 76mm !important; margin: 0 auto !important; border: none !important; padding: 2mm !important; }",
    ].join("\n");
  }
  return [
    "@page { size: A4 portrait; margin: 8mm; }",
    ".pos-print-a4 { width: 100% !important; max-width: 194mm !important; margin: 0 auto !important; }",
  ].join("\n");
}

function waitForIframeAssets(doc: Document): Promise<void> {
  const waiters: Array<Promise<void>> = [];

  for (const link of Array.from(doc.querySelectorAll('link[rel="stylesheet"]'))) {
    const el = link as HTMLLinkElement;
    if (el.sheet) continue;
    waiters.push(
      new Promise<void>((resolve) => {
        el.addEventListener("load", () => resolve(), { once: true });
        el.addEventListener("error", () => resolve(), { once: true });
      })
    );
  }

  for (const img of Array.from(doc.querySelectorAll("img"))) {
    if (img.complete) continue;
    waiters.push(
      new Promise<void>((resolve) => {
        img.addEventListener("load", () => resolve(), { once: true });
        img.addEventListener("error", () => resolve(), { once: true });
      })
    );
  }

  if (doc.fonts?.ready) {
    waiters.push(doc.fonts.ready.then(() => undefined).catch(() => undefined));
  }

  if (waiters.length === 0) return Promise.resolve();
  return Promise.race([
    Promise.all(waiters).then(() => undefined),
    new Promise<void>((resolve) => window.setTimeout(resolve, 600)),
  ]);
}

export async function printElementInIframe(
  sourceEl: HTMLElement | null,
  opts: { title: string; preset: PrintPagePreset }
): Promise<boolean> {
  if (!sourceEl || typeof window === "undefined" || typeof document === "undefined") {
    return false;
  }

  const nativePrinted = await printReceiptNativeIfAvailable({
    title: opts.title,
    preset: opts.preset,
    html: sourceEl.innerHTML,
    plainText: sourceEl.innerText ?? sourceEl.textContent ?? "",
  });
  if (nativePrinted) {
    return true;
  }

  document.getElementById(PRINT_IFRAME_ID)?.remove();

  const iframe = document.createElement("iframe");
  iframe.id = PRINT_IFRAME_ID;
  iframe.title = opts.title;
  iframe.setAttribute("aria-hidden", "true");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "1px";
  iframe.style.height = "1px";
  iframe.style.opacity = "0";
  iframe.style.pointerEvents = "none";
  iframe.style.border = "0";
  document.body.appendChild(iframe);

  const iframeWin = iframe.contentWindow;
  const iframeDoc = iframe.contentDocument;
  if (!iframeWin || !iframeDoc) {
    iframe.remove();
    return false;
  }

  const headNodes = Array.from(document.head.querySelectorAll('style, link[rel="stylesheet"]'))
    .map((node) => node.outerHTML)
    .join("\n");
  const rootHtmlClass = document.documentElement.className
    .split(/\s+/)
    .filter((c) => c && c !== "dark")
    .join(" ");

  iframeDoc.open();
  iframeDoc.write(`<!DOCTYPE html>
<html lang="en" class="${rootHtmlClass} nexa-print-doc">
<head>
  <meta charset="utf-8" />
  <base href="${window.location.origin}/" />
  <title>${opts.title.replaceAll("<", "&lt;").replaceAll(">", "&gt;")}</title>
  ${headNodes}
  <style>${buildPageRule(opts.preset)}</style>
</head>
<body class="nexa-print-body bg-receipt-paper text-receipt-ink font-sans antialiased">
  ${sourceEl.innerHTML}
</body>
</html>`);
  iframeDoc.close();

  await waitForIframeAssets(iframeDoc);

  await new Promise<void>((resolve) => {
    iframeWin.requestAnimationFrame(() => {
      iframeWin.requestAnimationFrame(() => resolve());
    });
  });

  const cleanup = (): void => {
    iframeWin.removeEventListener("afterprint", cleanup);
    window.setTimeout(() => {
      if (iframe.parentNode) iframe.remove();
    }, 300);
  };
  iframeWin.addEventListener("afterprint", cleanup);

  try {
    iframeWin.focus();
    iframeWin.print();
    return true;
  } catch {
    cleanup();
    return false;
  }
}
