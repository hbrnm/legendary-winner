// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render } from "@testing-library/react";
import { Sheet, keyboardInset } from "./sheet";

describe("keyboardInset", () => {
  it("e 0 fără tastatură și înălțimea tastaturii când apare", () => {
    expect(keyboardInset(800, { height: 800, offsetTop: 0 })).toBe(0);
    expect(keyboardInset(800, { height: 460, offsetTop: 0 })).toBe(340);
    // Pagina derulată sub tastatură: partea vizibilă a coborât, tastatura rămâne la fel de înaltă.
    expect(keyboardInset(800, { height: 460, offsetTop: 40 })).toBe(300);
    expect(keyboardInset(800, { height: 900, offsetTop: 0 })).toBe(0);
  });
});

describe("Sheet cu tastatura deschisă", () => {
  it("se ridică deasupra tastaturii și coboară la loc când tastatura dispare", () => {
    const vv = Object.assign(new EventTarget(), { height: 800, offsetTop: 0 });
    Object.defineProperty(window, "visualViewport", { value: vv, configurable: true });
    Object.defineProperty(window, "innerHeight", { value: 800, configurable: true });
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
      this.open = true;
    };
    const { getByRole, queryByText } = render(
      <Sheet open onClose={() => {}} title="Prânz" description="Descriere lungă">
        <input aria-label="Caută rețeta" />
      </Sheet>,
    );
    const dialog = getByRole("dialog", { name: "Prânz", hidden: true });
    expect(dialog.style.marginBottom).toBe("");
    expect(queryByText("Descriere lungă")).not.toBeNull();

    act(() => {
      vv.height = 460;
      vv.dispatchEvent(new Event("resize"));
    });
    expect(dialog.style.marginTop).toBe("4px");
    expect(dialog.style.marginBottom).toBe("340px");
    expect(dialog.style.maxHeight).toBe(`${Math.round(460 * 0.92)}px`);
    expect(queryByText("Descriere lungă")).toBeNull();

    act(() => {
      vv.height = 800;
      vv.dispatchEvent(new Event("resize"));
    });
    expect(dialog.style.marginTop).toBe("");
    expect(dialog.style.marginBottom).toBe("");
    expect(queryByText("Descriere lungă")).not.toBeNull();
  });

  it("se compactează și se ancorează sus pe Android când innerHeight scade odată cu tastatura", () => {
    const vv = Object.assign(new EventTarget(), { height: 800, offsetTop: 0 });
    Object.defineProperty(window, "visualViewport", { value: vv, configurable: true });
    Object.defineProperty(window, "innerHeight", { value: 800, configurable: true });
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
      this.open = true;
    };
    const { getByRole, getByLabelText } = render(
      <Sheet open onClose={() => {}} title="Sumă">
        <input aria-label="Valoare sumă" />
      </Sheet>,
    );
    const dialog = getByRole("dialog", { name: "Sumă", hidden: true });
    const input = getByLabelText("Valoare sumă");
    act(() => {
      input.focus();
      Object.defineProperty(window, "innerHeight", { value: 440, configurable: true });
      vv.height = 440;
      vv.dispatchEvent(new Event("resize"));
    });
    expect(dialog.style.marginTop).toBe("4px");
    expect(dialog.style.marginBottom).toBe("0px");
    expect(dialog.style.maxHeight).toBe(`${Math.floor(440 * 0.92)}px`);
  });
});

it("focalizează câmpul cerut după deschiderea dialogului, nu butonul de închidere", () => {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) { this.open = true; this.querySelector<HTMLButtonElement>("button")?.focus(); };
  const view = render(<Sheet open onClose={() => {}} title="Sumă rapidă"><input aria-label="Suma plătită" data-autofocus /></Sheet>);
  expect(document.activeElement).toBe(view.getByLabelText("Suma plătită"));
});

it("închiderea unui selector imbricat nu închide panoul de captură părinte", () => {
  const outerClose=vi.fn(); const innerClose=vi.fn();
  const view=render(<Sheet open onClose={outerClose} title="Captură bon"><Sheet open onClose={innerClose} title="Alege produsul"><input /></Sheet></Sheet>);
  const innerDialog = view.getByRole("dialog", { name: "Alege produsul", hidden: true }) as HTMLDialogElement;
  // Un eveniment close real este emis după ce browserul a eliminat starea open.
  innerDialog.open = false;
  fireEvent(innerDialog, new Event("close"));
  expect(innerClose).toHaveBeenCalledOnce();
  expect(outerClose).not.toHaveBeenCalled();
});
