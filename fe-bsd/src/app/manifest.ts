import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Eco Trade",
    short_name: "Eco Trade",
    description: "Eco Trade — setor sampah anorganik, jemput on-demand atau antar sendiri, saldo bisa dicairkan.",
    lang: "id",
    // Aplikasi dibuka di halaman masuk; guard route per role mengarahkan sesuai peran.
    start_url: "/login",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f4f8f5",
    theme_color: "#00c65c",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
