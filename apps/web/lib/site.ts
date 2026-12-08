// Central site settings. Change SHORT_DOMAIN when the real domain is chosen.
export const SITE = {
  name: "Atlinky",
  tagline: "Short links, QR codes, and clear click data.",
  description:
    "Atlinky turns long URLs into short, memorable links, makes QR codes for them, and shows who clicks.",
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
  SHORT_DOMAIN: "atlinky.example",
};

export const NAV_LINKS = [
  { href: "/features", label: "Features" },
  { href: "/pricing", label: "Pricing" },
  { href: "/docs", label: "Docs" },
] as const;
