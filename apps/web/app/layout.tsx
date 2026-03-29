import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { Providers } from "../src/app/providers";

export const metadata: Metadata = {
  title: "World Gen Preview",
  description: "Deterministic compiled-scene preview shell for the world engine."
};

export default function RootLayout({
  children
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
