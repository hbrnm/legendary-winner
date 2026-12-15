// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Chip, ChipGroup } from "./misc";

afterEach(cleanup);

describe("Chip — filtre rapide compacte", () => {
  it("păstrează zona de atins de 44 px și pastila vizuală mai joasă, verde plin când e activă", () => {
    render(<Chip active onClick={() => {}}>Toate</Chip>);
    const button = screen.getByRole("button", { name: "Toate" });
    expect(button.className).toContain("h-11");
    expect(button.getAttribute("aria-pressed")).toBe("true");
    const pill = button.firstElementChild as HTMLElement;
    expect(pill.className).toContain("h-9");
    expect(pill.className).toContain("bg-brand");
    expect(pill.className).toContain("text-brand-ink");
  });

  it("are contur fin când e inactivă și apelează onClick", () => {
    const onClick = vi.fn();
    render(<Chip active={false} onClick={onClick}>Protocol 0</Chip>);
    const button = screen.getByRole("button", { name: "Protocol 0" });
    expect(button.getAttribute("aria-pressed")).toBe("false");
    const pill = button.firstElementChild as HTMLElement;
    expect(pill.className).toContain("border-line");
    expect(pill.className).toContain("bg-surface");
    expect(pill.className).not.toContain("bg-brand");
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("grupează pastilele pe mai multe rânduri, fără derulare orizontală ascunsă", () => {
    render(
      <ChipGroup role="group" aria-label="Filtre">
        <Chip active>Toate</Chip>
        <Chip>Protocol 0</Chip>
      </ChipGroup>,
    );
    const group = screen.getByRole("group", { name: "Filtre" });
    expect(group.className).toContain("flex-wrap");
    expect(group.className).not.toContain("overflow-x-auto");
    expect(screen.getAllByRole("button")).toHaveLength(2);
  });
});
