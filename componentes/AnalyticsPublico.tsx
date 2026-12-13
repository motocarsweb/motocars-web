"use client";

import { Analytics } from "@vercel/analytics/next";

export default function AnalyticsPublico() {
  return (
    <Analytics beforeSend={(event) => {
      const pathname = new URL(event.url, window.location.origin).pathname;
      return pathname === "/admin" || pathname.startsWith("/admin/")
        ? null
        : event;
    }} />
  );
}
