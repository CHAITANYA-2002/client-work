/** @type {import('next').NextConfig} */
// Static-export build for the client-work GitHub Pages bundle.
// Served at /client-work/aria — the demo runs fully client-side (offline
// agent engine), so no API routes / server runtime are needed.
const nextConfig = {
  reactStrictMode: true,
  output: "export",
  basePath: "/client-work/aria",
  trailingSlash: true,
  images: { unoptimized: true },
};

module.exports = nextConfig;
