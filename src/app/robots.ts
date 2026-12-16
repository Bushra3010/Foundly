import type { MetadataRoute } from "next";
import { AI_CRAWLERS } from "@/lib/geo";

// /demos/ holds static copies of client projects (already noindex). Some contain links that build
// endless URLs (/vendors/_/_/...), and crawlers were spending ~95% of daily requests there.
const PRIVATE = ["/app", "/admin", "/onboarding", "/auth", "/login", "/signup", "/forgot-password", "/reset-password", "/api", "/demos/"];

export default function robots(): MetadataRoute.Robots {
  const base = process.env.APP_URL ?? "http://localhost:3000";
  return {
    rules: [
      // AI assistants and AI search are explicitly welcome on every public page:
      // being read by them is how businesses get mentioned in AI answers.
      { userAgent: [...AI_CRAWLERS], allow: ["/", "/llms.txt"], disallow: PRIVATE },
      { userAgent: "*", allow: "/", disallow: PRIVATE },
    ],
    sitemap: `${base}/sitemap.xml`,
  };
}
