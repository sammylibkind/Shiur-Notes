import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter";
import "@fontsource-variable/noto-sans-hebrew";
import "@fontsource/frank-ruhl-libre/hebrew-400.css";
import "@fontsource/frank-ruhl-libre/hebrew-500.css";
import "@fontsource/frank-ruhl-libre/hebrew-700.css";
import "@fontsource/frank-ruhl-libre/latin-400.css";
import "@fontsource/frank-ruhl-libre/latin-500.css";
import "@fontsource/noto-rashi-hebrew/hebrew-400.css";
import "@fontsource/noto-rashi-hebrew/hebrew-700.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Shiur Notebook",
  description: "A notebook for organizing a Gemara shiur around the passage learned each day.",
};

export const viewport: Viewport = {
  themeColor: "#faf8f3",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
