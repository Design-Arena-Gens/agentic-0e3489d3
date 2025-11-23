import "./globals.css";
import type { Metadata } from "next";
import { Inter } from "next/font/google";
import type { ReactNode } from "react";

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "600", "700"],
});

export const metadata: Metadata = {
  title: "Face Reader",
  description: "Real-time face detection web application built with Next.js.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className={inter.className}>
        <div className="app-shell">
          <header className="app-header">
            <h1>Face Reader</h1>
            <p>Detect faces in images, webcam feeds, or uploaded photos.</p>
          </header>
          <main className="app-main">{children}</main>
          <footer className="app-footer">
            <span>Built with Next.js and TensorFlow.js</span>
          </footer>
        </div>
      </body>
    </html>
  );
}
