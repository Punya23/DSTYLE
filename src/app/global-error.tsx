"use client";

import { useEffect } from "react";
import * as Sentry from "@sentry/nextjs";

/**
 * Catches errors thrown by the root layout itself — the one place `error.tsx`
 * can't reach, since every `error.tsx` boundary is nested *inside* the root
 * layout. Next.js requires this file to fully replace `<html>`/`<body>`
 * rather than compose with the layout, so it can't rely on `globals.css`,
 * fonts, or any provider that might be part of what just broke — hence plain
 * inline styles instead of the usual Tailwind classes.
 */
export default function GlobalError({
  error,
}: {
  error: Error & { digest?: string };
}) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "24px",
          fontFamily:
            "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
          backgroundColor: "#f8f4ed",
          color: "#2b1c18",
        }}
      >
        <div style={{ textAlign: "center", maxWidth: 420 }}>
          <p
            style={{
              fontSize: 10,
              letterSpacing: "0.2em",
              textTransform: "uppercase",
              color: "#7a5e30",
              marginBottom: 16,
            }}
          >
            Something went wrong
          </p>
          <h1 style={{ fontSize: 28, fontWeight: 600, margin: "0 0 16px" }}>
            The atelier hit a snag
          </h1>
          <p style={{ fontSize: 14, lineHeight: 1.6, color: "#4c443b", margin: "0 0 32px" }}>
            Please refresh the page. If it keeps happening, our team has already been notified.
          </p>
          {/* A plain anchor, deliberately: this file is the last line of
              defence when the root layout itself has thrown, so it should
              lean on as little app machinery as possible. A full page load
              also guarantees a clean remount instead of the client router
              retrying whatever just crashed. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a
            href="/"
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              padding: "14px 32px",
              fontSize: 11,
              fontWeight: 600,
              letterSpacing: "0.1em",
              textTransform: "uppercase",
              backgroundColor: "#2b1c18",
              color: "#ffffff",
              textDecoration: "none",
            }}
          >
            Return Home
          </a>
        </div>
      </body>
    </html>
  );
}
