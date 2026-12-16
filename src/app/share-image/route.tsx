import { ImageResponse } from "next/og";
import { siteName } from "@/server/seo";

export const dynamic = "force-static";

export function GET() {
  return new ImageResponse(
    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: "100%", height: "100%",
      background: "radial-gradient(ellipse at top right, #673623, #1e1e20 78%)", color: "#f6f8f5" }}>
      <svg width="152" height="152" viewBox="0 0 32 32">
        <path d="M0 7 7 0h25v25l-7 7H0z" fill="#ff761e" />
        <path fill="#10130f" d="M6 10h4v13H6zm6-4h4v17h-4zm6 8h4v9h-4zm6-5h3v14h-3z" />
      </svg>
      <span style={{ fontSize: 128, letterSpacing: "-5px", marginLeft: 42 }}>{siteName}</span>
    </div>,
    { width: 1200, height: 630 },
  );
}
