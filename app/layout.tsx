import type { Metadata, Viewport } from "next";
import "@fontsource-variable/anek-latin/wdth.css";
import "@fontsource-variable/anek-kannada/wdth.css";
import "@fontsource-variable/anek-devanagari/wdth.css";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Shop log", template: "%s | Shop log" },
  description: "Log what your shop buys and sells, and keep track of every product.",
};

// Lets the bar at the bottom reach past the home indicator on phones.
export const viewport: Viewport = { viewportFit: "cover", themeColor: "#ffffff" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
