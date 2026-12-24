import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import { AUTHOR, AUTHOR_URL, SITE } from "@/lib/site";
import { TAPE } from "@/lib/palette";
import "./globals.css";

const archivo = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font-archivo", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  applicationName: "gometric",
  authors: [{ name: `@${AUTHOR}`, url: AUTHOR_URL }],
  creator: `@${AUTHOR}`,
};
export const viewport: Viewport = { themeColor: TAPE, width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={archivo.variable}>
      <body>{children}</body>
    </html>
  );
}
