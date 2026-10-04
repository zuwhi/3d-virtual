import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Document tools: these load native binaries, WASM and worker scripts from
  // their own package folders at run time, so they must not be bundled.
  serverExternalPackages: ["pdfjs-dist", "@napi-rs/canvas", "tesseract.js"],
};

export default nextConfig;
