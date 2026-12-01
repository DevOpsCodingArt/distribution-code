import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import { DevAgentation } from "@/components/ui/DevAgentation";
import { ToastViewport } from "@/components/ui/ToastViewport";
import { THEME_INIT_SCRIPT } from "@/lib/client/theme-store";
import "./globals.css";

const saasSans = Inter({
  variable: "--font-saas-sans",
  weight: ["400", "500", "600", "700"],
  subsets: ["latin"],
  display: "swap",
});

const saasMono = JetBrains_Mono({
  variable: "--font-saas-mono",
  weight: ["400", "500", "600", "700"],
  subsets: ["latin"],
  display: "swap",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: "Enterprise Distribution & Hybrid POS SaaS",
  description:
    "Unified cloud platform for distribution, wholesale, and modern POS.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${saasSans.variable} ${saasMono.variable} h-full bg-background antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-dvh flex flex-col bg-background text-foreground font-sans">
        {children}
        <ToastViewport />
        {process.env.NODE_ENV === "development" && <DevAgentation />}
      </body>
    </html>
  );
}
