// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/app/language-provider";
import { FmdShoppingSheet } from "./fmd-sheet";
import { WalkTimerCard } from "./walk-timer-card";

const addItemMock = vi.fn().mockResolvedValue("item-1");
const createListMock = vi.fn().mockResolvedValue("list-new");

vi.mock("@/components/app/app-provider", () => ({
  useApp: () => ({ ctx: { userId: "u1", householdId: "h1", db: {} } }),
}));

vi.mock("@/components/app/hooks", () => ({
  useAction: () => ({
    busy: false,
    run: async (fn: (ctx: unknown) => Promise<unknown>) => fn({ db: {}, householdId: "h1" }),
  }),
  useData: () => [{ id: "list-1", name: "Cumpărături", archived_at: null }],
}));

vi.mock("@/components/ui/toast", () => ({
  useToast: () => vi.fn(),
}));

vi.mock("@/lib/services/shopping", () => ({
  addItem: (...args: unknown[]) => addItemMock(...args),
  createList: (...args: unknown[]) => createListMock(...args),
}));

function renderWithLanguage(ui: React.ReactElement) {
  return render(<LanguageProvider>{ui}</LanguageProvider>);
}

afterEach(() => {
  cleanup();
  addItemMock.mockClear();
  createListMock.mockClear();
});

describe("Protocol 0 UI components", () => {
  it("blocks FMD shopping list when an exclusion is checked and allows adding 16 items when clear", async () => {
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
      this.open = true;
    };
    const onClose = vi.fn();
    renderWithLanguage(<FmdShoppingSheet open onClose={onClose} />);

    const addBtn = screen.getByRole("button", { name: "Adaugă lista FMD (16)" }) as HTMLButtonElement;
    expect(addBtn.disabled).toBe(true);

    const pregnancyBox = screen.getByLabelText(/Sarcină sau alăptare/);
    fireEvent.click(pregnancyBox);
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(addBtn.disabled).toBe(true);

    fireEvent.click(pregnancyBox);
    fireEvent.click(screen.getByLabelText(/Confirm că nu mă aflu/));
    expect(addBtn.disabled).toBe(false);

    fireEvent.click(addBtn);
    await waitFor(() => expect(addItemMock).toHaveBeenCalledTimes(16));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("starts and stops the 10-minute post-meal walk timer", () => {
    renderWithLanguage(<WalkTimerCard compact />);
    fireEvent.click(screen.getByRole("button", { name: "Pornește 10:00" }));
    expect(screen.getByText(/^(10:00|09:59)$/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Oprește" }));
    expect(screen.getByRole("button", { name: "Pornește 10:00" })).toBeTruthy();
  });
});
