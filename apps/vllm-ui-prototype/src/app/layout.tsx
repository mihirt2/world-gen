import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "vLLM UI Prototype",
  description: "Isolated prompt-feedback prototype for world authoring.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
