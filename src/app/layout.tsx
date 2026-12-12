import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import "./brand.css";
import "./navigation.css";
import { fontVariables } from "./fonts";
import { ActiveShoppingListProvider } from "@/components/shopping/active-list-provider";
import { AppProvider } from "@/components/app/app-provider";
import { LanguageProvider } from "@/components/app/language-provider";
import { ToastProvider } from "@/components/ui/toast";
import { InstallAppProvider } from "@/components/app/install-app";
import { ServiceWorker } from "@/components/app/service-worker";
import { THEME_BOOTSTRAP, THEME_COLORS } from "@/lib/theme";

export const metadata: Metadata = {
  title: { default: "Cămara", template: "%s · Cămara" },
  description: "Cumpărături, rețete, planul meselor și bugetul gospodăriei, într-un singur loc.",
  applicationName: "Cămara",
  appleWebApp: { capable: true, title: "Cămara", statusBarStyle: "default" },
  other: { "apple-mobile-web-app-capable": "yes" },
  formatDetection: { telephone: false },
  icons: {
    // The SVG monogram from the brand package is the canonical browser icon.
    // Its embedded prefers-color-scheme rules select the proper light/dark artwork.
    icon: [{ url: "/icons/camara.svg", type: "image/svg+xml" }],
    shortcut: [{ url: "/icons/camara.svg", type: "image/svg+xml" }],
    apple: [
      { url: "/icons/apple-touch-icon-light.png", sizes: "180x180", type: "image/png", media: "(prefers-color-scheme: light)" },
      { url: "/icons/apple-touch-icon-dark.png", sizes: "180x180", type: "image/png", media: "(prefers-color-scheme: dark)" },
    ],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: THEME_COLORS.luminos },
    { media: "(prefers-color-scheme: dark)", color: THEME_COLORS.intunecat },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ro" className={fontVariables} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOTSTRAP }} />
      </head>
      <body className="antialiased">
        <LanguageProvider>
        <ToastProvider>
          <InstallAppProvider>
            <AppProvider><ActiveShoppingListProvider>{children}</ActiveShoppingListProvider></AppProvider>
          </InstallAppProvider>
        </ToastProvider>
        </LanguageProvider>
        <ServiceWorker />
      </body>
    </html>
  );
}
