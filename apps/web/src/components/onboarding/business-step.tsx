"use client";

import type { BusinessTypeOption } from "@rental/shared";
import {
  Camera,
  Construction,
  Lightbulb,
  MonitorPlay,
  Package,
  Speaker,
  Wrench,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { FormAlert } from "@/components/auth/form-alert";
import { StepActions } from "@/components/onboarding/form-layout";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api-client";
import { cn } from "@/lib/utils";

// Decoration only: a type added to the database appears with the fallback icon.
const icons: Record<string, LucideIcon> = {
  sound_lighting: Speaker,
  led_wall_event: MonitorPlay,
  camera_photography: Camera,
  construction: Construction,
  generator_machinery: Zap,
  tools_industrial: Wrench,
  other: Package,
};

interface BusinessStepProps {
  selected: string[];
  onChange: (selected: string[]) => void;
  onBack: () => void;
  onSubmit: () => void;
  failure?: string | null;
}

export function BusinessStep({ selected, onChange, onBack, onSubmit, failure }: BusinessStepProps) {
  const [types, setTypes] = useState<BusinessTypeOption[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);

  const load = useCallback(
    () =>
      api<BusinessTypeOption[]>("GET", "/business-types").then((result) => {
        if (result.success) setTypes(result.data);
        setLoadError(result.success ? null : result.error.message);
      }),
    [],
  );
  useEffect(() => void load(), [load]);

  const toggle = (key: string) => {
    setMissing(false);
    onChange(selected.includes(key) ? selected.filter((item) => item !== key) : [...selected, key]);
  };

  return (
    <form
      noValidate
      method="post"
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (selected.length === 0) setMissing(true);
        else onSubmit();
      }}
    >
      {failure && <FormAlert tone="error">{failure}</FormAlert>}
      {loadError && (
        <FormAlert tone="error">
          {loadError}{" "}
          <button type="button" className="font-bold underline" onClick={() => void load()}>
            Try again
          </button>
        </FormAlert>
      )}

      <fieldset aria-describedby={missing ? "business-error" : undefined}>
        <legend className="sr-only">Business categories</legend>
        <div className="grid gap-3 @lg:grid-cols-2">
          {!types &&
            !loadError &&
            Array.from({ length: 6 }, (_, index) => <Skeleton key={index} className="h-22" />)}
          {types?.map((type) => {
            const Icon = icons[type.key] ?? Lightbulb;
            const checked = selected.includes(type.key);
            return (
              <label
                key={type.key}
                className={cn(
                  "bg-card has-focus-visible:outline-ring hover:border-input flex cursor-pointer items-center gap-3 rounded-lg border p-4 shadow-xs transition-colors has-focus-visible:outline-2 @lg:last:odd:col-span-2",
                  checked && "border-primary-border bg-accent ring-primary-border ring-1",
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    "grid size-10 shrink-0 place-items-center rounded-md transition-colors",
                    checked ? "bg-primary text-primary-foreground" : "bg-secondary",
                  )}
                >
                  <Icon className="size-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm leading-snug font-bold">{type.name}</span>
                  <span className="text-muted-foreground mt-0.5 block text-xs">
                    {type.description}
                  </span>
                </span>
                <Checkbox checked={checked} onCheckedChange={() => toggle(type.key)} />
              </label>
            );
          })}
        </div>
      </fieldset>

      {missing && (
        <p id="business-error" role="alert" className="text-destructive text-xs font-bold">
          Choose at least one business type
        </p>
      )}

      <StepActions>
        <Button type="button" variant="outline" size="lg" onClick={onBack}>
          Back
        </Button>
        <Button type="submit" size="lg" disabled={!types}>
          Create workspace
        </Button>
      </StepActions>
    </form>
  );
}
