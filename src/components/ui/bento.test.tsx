// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { BentoCard, BentoGrid, BentoTileHeader, StatTile } from "./bento";

describe("primitive Bento", () => {
  it("randează BentoGrid cu 2 coloane pe mobil pentru metrici scurte", () => {
    const { container } = render(
      <BentoGrid cols={2} desktopCols={3}>
        <div>A</div>
        <div>B</div>
      </BentoGrid>,
    );
    const grid = container.firstElementChild;
    expect(grid?.className).toContain("bento-grid-2");
    expect(grid?.className).toContain("md:grid-cols-3");
  });

  it("randează BentoCard ca link sau buton când primește href / onClick", () => {
    const onClick = vi.fn();
    render(
      <>
        <BentoCard href="/buget">Mergi la buget</BentoCard>
        <BentoCard onClick={onClick}>Acțiune</BentoCard>
      </>,
    );
    expect(screen.getByRole("link", { name: "Mergi la buget" }).getAttribute("href")).toBe("/buget");
    screen.getByRole("button", { name: "Acțiune" }).click();
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("randează StatTile cu valoare tabulară, etichetă și hint", () => {
    render(<StatTile label="Buget rămas" value="420 lei" hint="din 1.200 lei" tone="info" />);
    expect(screen.getByText("Buget rămas")).toBeTruthy();
    expect(screen.getByText("420 lei")).toBeTruthy();
    expect(screen.getByText("din 1.200 lei")).toBeTruthy();
  });

  it("randează BentoTileHeader cu titlu și acțiune", () => {
    render(<BentoTileHeader title="Expiră curând" action={<span>Vezi tot</span>} />);
    expect(screen.getByText("Expiră curând")).toBeTruthy();
    expect(screen.getByText("Vezi tot")).toBeTruthy();
  });
});
