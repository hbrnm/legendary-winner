"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { StandalonePage } from "@/components/ui/standalone-page";
import { useRouter, useSearchParams } from "next/navigation";
import { Users } from "@/components/ui/icons";
import { useApp } from "@/components/app/app-provider";
import { useLanguage } from "@/components/app/language-provider";
import { Button } from "@/components/ui/button";
import { Card, Spinner, PageTitle } from "@/components/ui/misc";
import { acceptInvitation, previewInvitation } from "@/lib/services/household";
import { UserError } from "@/lib/services/context";
import { isCloudConfigured } from "@/lib/supabase/client";

function InvitationScreen() {
  const { locale } = useLanguage();
  const tr = (ro: string, en: string) => (locale === "en" ? en : ro);
  const token = useSearchParams().get("token") ?? "";
  const app = useApp();
  const router = useRouter();
  const [preview, setPreview] = useState<Awaited<ReturnType<typeof previewInvitation>> | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const signedIn = app.status === "ready" || app.status === "no_household";

  useEffect(() => {
    if (app.mode !== "cloud" || !signedIn || !token) return;
    previewInvitation(token)
      .then((res) => setPreview(res ?? null))
      .catch((e) => setError(e instanceof UserError ? e.message : tr("Nu am putut verifica invitația.", "Could not verify the invitation.")));
  }, [app.mode, signedIn, token, locale]);

  if (!isCloudConfigured || app.mode === "demo") return (
    <Centered title={tr("Invitațiile cer un cont", "Invitations require an account")}>
      {tr("Aplicația rulează în mod demonstrativ, fără conturi.", "The app is running in demo mode without accounts.")}
      {isCloudConfigured && (
        <a href={`/autentificare/?demo=0&inapoi=${encodeURIComponent(`/invitatie/?token=${token}`)}`} className="mt-6 inline-flex min-h-12 items-center justify-center rounded-full bg-brand px-6 font-medium text-brand-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">{tr("Intră în cont", "Sign in")}</a>
      )}
    </Centered>
  );
  if (app.status === "loading") return <Spinner />;
  if (!signedIn) {
    return (
      <Centered title={tr("Ai fost invitat într-o gospodărie", "You've been invited to a household")}>
        {tr("Intră în cont sau fă-ți unul, apoi acceptă invitația.", "Sign in or create an account, then accept the invitation.")}
        <Link href={`/autentificare/?inapoi=${encodeURIComponent(`/invitatie/?token=${token}`)}`} className="mt-6 inline-flex h-12 items-center rounded-full bg-brand px-5 font-medium text-brand-ink">
          {tr("Continuă", "Continue")}
        </Link>
      </Centered>
    );
  }
  if (error) return <Centered title={tr("Invitația nu poate fi folosită", "Invitation cannot be used")}>{error}</Centered>;
  if (!token || preview === null) return <Centered title={tr("Invitația nu mai este valabilă", "Invitation is no longer valid")}>{tr("A expirat, a fost anulată sau a fost deja folosită. Cere o invitație nouă.", "It has expired, been canceled, or already been used. Ask for a new invitation.")}</Centered>;
  if (preview === undefined) return <Spinner />;

  return (
    <Centered title={tr(`Intră în „${preview.household_name}”`, `Join “${preview.household_name}”`)}>
      {locale === "en"
        ? `${preview.invited_by} invited you as ${preview.role === "admin" ? "an admin" : "a member"}. You will view and edit the household's lists, meal plan, pantry, and budget together.`
        : `${preview.invited_by} te-a invitat ca ${preview.role === "admin" ? "administrator" : "membru"}. Vei vedea și vei modifica împreună listele, planul, cămara și bugetul gospodăriei.`}
      <Button
        className="mt-6"
        size="lg"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            const id = await acceptInvitation(token);
            await app.refreshHouseholds();
            await app.switchHousehold(id);
            router.replace("/");
          } catch (e) {
            setError(e instanceof UserError ? e.message : tr("Nu am putut accepta invitația.", "Could not accept the invitation."));
          } finally {
            setBusy(false);
          }
        }}
      >
        {tr("Accept invitația", "Accept invitation")}
      </Button>
    </Centered>
  );
}

function Centered({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <StandalonePage centered>
      <Card className="flex flex-col items-center p-6 text-center">
        <span className="mb-5 inline-flex h-16 w-16 items-center justify-center rounded-full bg-brand-soft text-brand">
          <Users size={28} />
        </span>
        <PageTitle>{title}</PageTitle>
        <div className="mt-2 flex flex-col items-center text-ink-2">{children}</div>
      </Card>
    </StandalonePage>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<Spinner />}>
      <InvitationScreen />
    </Suspense>
  );
}
