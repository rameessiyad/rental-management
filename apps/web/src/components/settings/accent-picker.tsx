"use client";

import { Check, Pipette } from "lucide-react";
import { OptionCard } from "@/components/settings/option-card";
import { readableOn } from "@/lib/appearance/colors";
import { accentPresets } from "@/lib/appearance/preferences";

interface AccentPickerProps {
  value: string;
  onChange: (accent: string) => void;
}

export function AccentPicker({ value, onChange }: AccentPickerProps) {
  const isCustom = !accentPresets.some((preset) => preset.value === value);

  return (
    <div className="space-y-4">
      <fieldset className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <legend className="sr-only">Accent color</legend>
        {accentPresets.map((preset) => (
          <OptionCard
            key={preset.value}
            name="accent"
            value={preset.value}
            checked={value === preset.value}
            onSelect={onChange}
          >
            <span
              aria-hidden
              className="grid size-7 shrink-0 place-items-center rounded-md"
              style={{ background: preset.value, color: readableOn(preset.value) }}
            >
              {value === preset.value && <Check className="size-4" />}
            </span>
            {preset.name}
          </OptionCard>
        ))}
      </fieldset>

      <label className="flex flex-wrap items-center gap-3 rounded-lg border border-dashed p-3 text-sm">
        <Pipette className="text-muted-foreground size-4" />
        <span className="font-semibold">Custom color</span>
        <span className="text-muted-foreground tabular-nums">
          {isCustom ? value.toUpperCase() : "Pick any color"}
        </span>
        <input
          type="color"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="border-input ml-auto h-9 w-14 cursor-pointer rounded-md border bg-transparent p-1"
        />
      </label>
    </div>
  );
}
