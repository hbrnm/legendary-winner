import { Inter, Plus_Jakarta_Sans } from "next/font/google";

const inter = Inter({
  subsets: ["latin", "latin-ext"],
  variable: "--font-inter",
  display: "swap",
});

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin", "latin-ext"],
  variable: "--font-plus-jakarta-sans",
  display: "swap",
});

/** Clasele pentru fonturi se atașează pe <html>; latin-ext acoperă diacriticele românești. */
export const fontVariables = [inter, plusJakartaSans].map((font) => font.variable).join(" ");
