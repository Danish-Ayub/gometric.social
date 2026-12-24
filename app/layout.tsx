import type { Metadata, Viewport } from "next";
import { Gabarito } from "next/font/google";
import { NIGHT } from "@/lib/palette";
import { AUTHOR, AUTHOR_URL, SITE } from "@/lib/site";
import "./globals.css";

const gabarito = Gabarito({ subsets: ["latin"], variable: "--font", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  applicationName: "gometric",
  authors: [{ name: `@${AUTHOR}`, url: AUTHOR_URL }],
  creator: `@${AUTHOR}`,
};
export const viewport: Viewport = { themeColor: NIGHT, colorScheme: "dark", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={gabarito.variable}>
      <body>{children}</body>
    </html>
  );
}
