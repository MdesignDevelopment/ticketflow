import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Pin Turbopack's root to this project. Left to infer it, Turbopack takes the folder of the highest lockfile it finds
  // (e.g. a stray package-lock.json in the user folder) and watches everything under it, which can exhaust the machine.
  turbopack: { root: path.resolve(__dirname) },
  serverExternalPackages: ['@react-pdf/renderer'],
  // The PDF routes read the static DS font files from node_modules at render time (src/lib/report-pdf/fonts.ts).
  outputFileTracingIncludes: {
    '/api/**': [
      './node_modules/@fontsource/figtree/files/figtree-latin-*.woff',
      './node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-*-normal.woff',
    ],
  },
  // Dev only: lets the HMR websocket connect when the app is opened via 127.0.0.1 instead of localhost.
  allowedDevOrigins: ['127.0.0.1'],
};

export default nextConfig;
