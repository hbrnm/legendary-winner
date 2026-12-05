import type { MetadataRoute } from "next";

export const dynamic = "force-static";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Cămara — cumpărături, rețete și buget",
    short_name: "Cămara",
    description: "Liste de cumpărături comune, rețete, planul meselor, cămara și bugetul gospodăriei.",
    lang: "ro",
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#F7F5F8",
    theme_color: "#6750A4",
    categories: ["food", "lifestyle", "shopping", "finance"],
    icons: [
      { src: "/icons/camara.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    share_target: { action: "/retete/import/", method: "GET", params: { title: "title", text: "text", url: "url" } },
    shortcuts: [
      { name: "Lista de cumpărături", url: "/cumparaturi/", icons: [{ src: "/icons/camara.svg", sizes: "any", type: "image/svg+xml" }] },
      { name: "Planul meselor", url: "/plan/", icons: [{ src: "/icons/camara.svg", sizes: "any", type: "image/svg+xml" }] },
    ],
  };
}
