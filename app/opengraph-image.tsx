import { ImageResponse } from "next/og";
import { siteUrl } from "@/lib/site-url";

export const alt = "AI Tools, Open-Source AI & Tech Trends — AI Tech Radar";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "66px 76px",
          background: "#f6f7f5",
          color: "#16201b",
          fontFamily: "Arial, sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div
            style={{
              width: 48,
              height: 48,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              borderRadius: 12,
              background: "#eaf3ed",
              border: "1px solid #bfd6c7",
              color: "#2f704f",
              fontSize: 26,
              fontWeight: 800,
            }}
          >
            R
          </div>
          <div style={{ display: "flex", fontSize: 22, fontWeight: 700 }}>
            AI TECH RADAR
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div
            style={{
              display: "flex",
              color: "#2f704f",
              fontSize: 18,
              fontWeight: 700,
              letterSpacing: 4,
            }}
          >
            DISCOVER · INSPECT · UNDERSTAND
          </div>
          <div
            style={{
              display: "flex",
              maxWidth: 930,
              fontSize: 72,
              lineHeight: 1.04,
              fontWeight: 750,
              letterSpacing: -3,
            }}
          >
            Find technology worth exploring.
          </div>
          <div
            style={{
              display: "flex",
              maxWidth: 850,
              color: "#29362f",
              fontSize: 25,
              lineHeight: 1.4,
            }}
          >
            Useful AI tools, open-source projects and emerging ideas — with evidence from the source.
          </div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            color: "#29362f",
            fontSize: 18,
          }}
        >
          <span>For developers and AI builders</span>
          <span>{new URL(siteUrl).host}</span>
        </div>
      </div>
    ),
    { ...size },
  );
}
