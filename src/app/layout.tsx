import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";

import MobileAutoRedirect from "@/components/mobile/MobileAutoRedirect";
import PwaUpdateHandler from "@/components/PwaUpdateHandler";
import PwaInstallPrompt from "@/components/pwa/PwaInstallPrompt";
import { ThemeProvider } from "@/context/ThemeContext";

import "@aws-amplify/ui-react/styles.css";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "SKTech",
  description:
    "Integrated E-Governance and Emerging Technology Platform for SK Councils",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "SKTech Mobile",
  },
  icons: {
    apple: "/apple-icon.png",
    icon: [
      { url: "/favicon.ico", sizes: "any", type: "image/x-icon" },
      { url: "/icon.png", sizes: "192x192", type: "image/png" },
    ],
  },
};

export const viewport: Viewport = {
  themeColor: "#b91c1c",
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="theme-government-dark" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function () {
                try {
                  var saved = localStorage.getItem("sktech.theme");
                  var systemLight = window.matchMedia("(prefers-color-scheme: light)").matches;
                  var theme = saved === "system"
                    ? (systemLight ? "minimal-light" : "government-dark")
                    : saved === "minimal-light" || saved === "emerald-authority" || saved === "royal-purple" || saved === "midnight-elite" || saved === "government-dark"
                      ? saved
                      : "government-dark";
                  document.documentElement.classList.remove("theme-system", "theme-government-dark", "theme-emerald-authority", "theme-royal-purple", "theme-minimal-light", "theme-midnight-elite");
                  document.documentElement.classList.add("theme-" + theme);
                  document.documentElement.style.colorScheme = theme === "minimal-light" ? "light" : "dark";
                } catch (error) {}
              })();
            `,
          }}
        />
        <meta name="theme-color" content="#b91c1c" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <link rel="manifest" href="/manifest.json" />
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        {process.env.SKTECH_DEMO_DATASET === "true" && process.env.RAILWAY_ENVIRONMENT_NAME === "sktech-capstone-demo" &&
          process.env.RAILWAY_ENVIRONMENT_ID && process.env.RAILWAY_ENVIRONMENT_ID === process.env.SKTECH_DEMO_ENVIRONMENT_ID ? (
          <div role="status" className="relative z-[100] bg-amber-300 px-4 py-2 text-center text-sm font-bold text-slate-950">
            Demonstration environment · Synthetic registration data
          </div>
        ) : null}
        <ThemeProvider>
          <PwaUpdateHandler />
          <PwaInstallPrompt />
          <MobileAutoRedirect />
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
