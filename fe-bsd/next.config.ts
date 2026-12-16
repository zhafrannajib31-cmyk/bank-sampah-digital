import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  allowedDevOrigins: ["*.ngrok-free.app", "*.ngrok-free.dev", "*.ngrok.io", "*.ngrok.app"],
  cacheComponents: true,
  partialPrefetching: true,
  // Proxy same-origin: satu tunnel (mis. ngrok ke port 3000) cukup untuk testing di HP.
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${process.env.API_PROXY_URL ?? "http://localhost:3001"}/:path*`,
      },
      {
        source: "/uploads/:path*",
        destination: `${process.env.API_PROXY_URL ?? "http://localhost:3001"}/uploads/:path*`,
      },
    ];
  },
  // Gambar statis di public/ tidak ber-hash: cache 1 hari + revalidate di latar (shortcut: ganti nama berkas
  // atau perpanjang cache bila aset sering berubah). Halaman dan data pengguna tidak ikut di-cache.
  async headers() {
    return [
      {
        source: "/:dir(nasabah|petugas|auth|onboarding|icons)/:file(.+\\.(?:svg|png|jpg))",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=86400, stale-while-revalidate=604800",
          },
        ],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
