import type { NextConfig } from "next";

/**
 * Names and pictures are kept by the GAMA Laravel app (home/api/virtual-company),
 * which signs the visitor in with its session cookie, so the browser must
 * talk to one origin.
 *
 * Development: set LARAVEL_ORIGIN (e.g. http://127.0.0.1:8000) and every path
 * Next.js does not serve itself (the API, /storage images, /login) is
 * forwarded to Laravel. Production: leave it empty and let the reverse proxy
 * serve both apps on the same origin.
 */
const laravelOrigin = process.env.LARAVEL_ORIGIN?.replace(/\/+$/, "");

const nextConfig: NextConfig = {
  async rewrites() {
    if (!laravelOrigin) return [];
    return {
      beforeFiles: [],
      afterFiles: [],
      fallback: [{ source: "/:path*", destination: `${laravelOrigin}/:path*` }],
    };
  },
};

export default nextConfig;
