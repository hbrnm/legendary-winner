import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import * as icons from "./icons";

describe("iconițele Cămarei (Phosphor)", () => {
  for (const [name, Icon] of Object.entries(icons)) {
    if (typeof Icon !== "function") continue;
    it(`${name} se desenează cu culoarea textului și e ascunsă cititorului de ecran`, () => {
      const html = renderToStaticMarkup(<Icon size={20} strokeWidth={2} className="text-brand" />);
      expect(html).toMatch(/^<svg\b/);
      expect(html).toContain('width="20"');
      expect(html).toContain('height="20"');
      expect(html).toContain('viewBox="0 0 256 256"');
      expect(html).toContain('fill="currentColor"');
      expect(html).toContain('aria-hidden="true"');
      expect(html.match(/class="([^"]*)"/)?.[1].split(" ")).toContain("text-brand");
      expect(html).toMatch(/<(path|circle|ellipse|line|polyline|polygon|rect)\b/);
    });
  }
});
