"use client";

import { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AppShell } from "@/components/app/shell";
import { Spinner } from "@/components/ui/misc";
import collection from "@/data/recipes/protocol-zero.json";

type Recipe = (typeof collection.recipes)[number];
const recipes = collection.recipes as Recipe[];

function ProtocolZeroRedirect() {
  const params = useSearchParams();
  const router = useRouter();
  const selectedId = params.get("id");

  useEffect(() => {
    const selected = selectedId ? recipes.find((recipe) => recipe.id === selectedId) : undefined;
    if (selected) {
      router.replace(`/retete/reteta/?id=${encodeURIComponent(selected.catalog_recipe_id)}`);
      return;
    }
    router.replace("/retete/?protocol=1");
  }, [router, selectedId]);

  return <Spinner />;
}

export default function Page() {
  return (
    <AppShell>
      <Suspense fallback={<Spinner />}>
        <ProtocolZeroRedirect />
      </Suspense>
    </AppShell>
  );
}
