// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const searchParams = new URLSearchParams();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => searchParams,
}));

vi.mock("@/components/app/app-provider", () => ({
  useApp: () => ({ status: "ready", mode: "cloud", refreshHouseholds: vi.fn() }),
}));

vi.mock("@/lib/supabase/client", () => ({
  isCloudConfigured: true,
}));

const previewInvitation = vi.fn();
vi.mock("@/lib/services/household", () => ({
  previewInvitation: (...args: unknown[]) => previewInvitation(...args),
  acceptInvitation: vi.fn(),
}));

import InvitationPage from "./page";

describe("pagina de invitație", () => {
  it("afișează mesajul de invitație nevalabilă când lipsește token-ul", async () => {
    render(<InvitationPage />);
    await waitFor(() => {
      expect(screen.getByText("Invitația nu mai este valabilă")).toBeTruthy();
    });
    expect(previewInvitation).not.toHaveBeenCalled();
  });
});
