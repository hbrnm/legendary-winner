"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/components/app/language-provider";
import { Sheet } from "@/components/ui/sheet";

import type { CookingProgress } from "@/lib/cooking-progress";

export function CookingMode({
  open, recipe, progress, ingredients, steps, onStep, onClose, onFinish,
}: {
  open: boolean;
  recipe: string;
  progress: CookingProgress;
  ingredients: { id: string; name: string; quantity: string }[];
  steps: { id: string; text: string }[];
  onStep: (stepId: string | null) => void;
  onClose: () => void;
  onFinish: () => void;
}) {
  const { locale } = useLanguage();
  const tr = (ro: string, en: string) => locale === "en" ? en : ro;
  const [ingredientsOpen, setIngredientsOpen] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const index = steps.findIndex(step => step.id === progress.stepId);
  const step = steps[index];
  const showingIngredients = !step || ingredientsOpen;

  useEffect(() => {
    heading.current?.scrollIntoView({ block: "nearest" });
    heading.current?.focus({ preventScroll: true });
  }, [open, step?.id, showingIngredients]);

  return (
    <Sheet
      open={open}
      fullscreen
      onClose={() => {
        setIngredientsOpen(false);
        onClose();
      }}
      title={tr("Mod de gătit", "Cooking mode")}
      footer={
        <div className="mx-auto flex max-w-xl gap-3">
          {step && !showingIngredients && (
            <Button variant="secondary" onClick={() => onStep(steps[index - 1]?.id ?? null)}>{tr("Înapoi", "Back")}</Button>
          )}
          {showingIngredients ? (
            <Button className="min-w-0 flex-1" onClick={() => {
              if (!step) onStep(steps[0].id);
              setIngredientsOpen(false);
            }}>
              {step ? tr("Continuă prepararea", "Continue cooking") : tr("Începe prepararea", "Start cooking")}
            </Button>
          ) : index + 1 < steps.length ? (
            <Button className="flex-1" onClick={() => onStep(steps[index + 1].id)}>{tr("Următorul", "Next")}</Button>
          ) : (
            <Button className="flex-1" onClick={onFinish}>{tr("Am gătit", "I’m done")}</Button>
          )}
        </div>
      }
    >
      <div className="mx-auto max-w-xl">
        <p className="text-sm text-on-surface-variant">{recipe} · {progress.servings} {progress.servings === 1 ? tr("porție", "serving") : tr("porții", "servings")}</p>
        <h3 ref={heading} tabIndex={-1} data-autofocus className="mt-6 text-2xl font-semibold outline-none">
          {showingIngredients ? tr("Ingrediente", "Ingredients") : tr(`Pasul ${index + 1} din ${steps.length}`, `Step ${index + 1} of ${steps.length}`)}
        </h3>
        {showingIngredients ? (
          ingredients.length ? (
            <ul className="mt-4 divide-y divide-outline-variant">
              {ingredients.map(ingredient => (
                <li key={ingredient.id} className="flex items-baseline justify-between gap-4 py-3">
                  <span className="min-w-0 break-words text-base">{ingredient.name}</span>
                  <span className="shrink-0 text-sm font-semibold tabular">{ingredient.quantity}</span>
                </li>
              ))}
            </ul>
          ) : <p className="mt-4 text-on-surface-variant">{tr("Rețeta nu are ingrediente listate.", "No ingredients are listed for this recipe.")}</p>
        ) : (
          <>
            <p className="mt-4 whitespace-pre-line break-words text-[clamp(1.25rem,5.5vw,2rem)] leading-relaxed">{step.text}</p>
            <Button variant="outlined" size="sm" className="mt-6" onClick={() => setIngredientsOpen(true)}>{tr("Vezi ingredientele", "View ingredients")}</Button>
          </>
        )}
      </div>
    </Sheet>
  );
}
