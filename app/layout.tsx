import type { Metadata, Viewport } from "next";
import "@fontsource/anton/latin-400.css";
import "@fontsource/barlow-condensed/latin-700.css";
import "@fontsource/barlow/latin-600.css";
import "@fontsource/barlow/latin-800.css";
import "./globals.css";
export const metadata: Metadata = {
  title: "One Shot",
  description:
    "One agent. One bullet. Bend time to solve endless 3D spy puzzles.",
};
export const viewport: Viewport = {
  themeColor: "#0a1018",
  viewportFit: "cover",
};
export default function Root({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
