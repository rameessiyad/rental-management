"use client";

import { Monitor, Moon, RotateCcw, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { SectionCard } from "@/components/common/section-card";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { AccentPicker } from "@/components/settings/accent-picker";
import { AppearancePreview } from "@/components/settings/appearance-preview";
import { OptionCard } from "@/components/settings/option-card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { defaultPreferences, type AppearancePreferences } from "@/lib/appearance/preferences";
import { useAppearance } from "@/lib/appearance/use-appearance";

const modes = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
];

const selects = [
  {
    key: "density",
    label: "Density",
    hint: "Spacing and text size across the app",
    options: [
      ["comfortable", "Comfortable"],
      ["compact", "Compact"],
    ],
  },
  {
    key: "corners",
    label: "Corner style",
    hint: "Shape of buttons, inputs and cards",
    options: [
      ["sharp", "Sharp"],
      ["soft", "Soft"],
      ["round", "Round"],
    ],
  },
] as const;

const toggles = [
  { key: "reduceMotion", label: "Reduce motion", hint: "Turn off transitions and animations" },
  { key: "sidebarCollapsed", label: "Collapsed sidebar", hint: "Show icons only on desktop" },
] as const;

export function AppearanceSettings() {
  const { theme, setTheme } = useTheme();
  const { preferences, setPreferences } = useAppearance();

  function reset() {
    setPreferences(defaultPreferences);
    setTheme("system");
    toast.success("Appearance reset to default");
  }

  return (
    <PageContainer>
      <PageHeader
        title="Appearance"
        description="Make Rental yours. Changes apply immediately and are saved in this browser."
        actions={
          <Button variant="outline" onClick={reset} disabled={!preferences}>
            <RotateCcw />
            Reset to default
          </Button>
        }
      />

      {!preferences ? (
        <Skeleton className="h-96" />
      ) : (
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
          <div className="min-w-0 space-y-6">
            <SectionCard title="Color mode" description="System follows your device">
              <fieldset className="grid gap-3 sm:grid-cols-3">
                <legend className="sr-only">Color mode</legend>
                {modes.map(({ value, label, icon: Icon }) => (
                  <OptionCard
                    key={value}
                    name="mode"
                    value={value}
                    checked={theme === value}
                    onSelect={setTheme}
                  >
                    <Icon className="size-4" />
                    {label}
                  </OptionCard>
                ))}
              </fieldset>
            </SectionCard>

            <SectionCard
              title="Accent color"
              description="Buttons, navigation, tabs and focus rings. Text color adjusts for contrast."
            >
              <AccentPicker
                value={preferences.accent}
                onChange={(accent) => setPreferences({ accent })}
              />
            </SectionCard>

            <SectionCard title="Interface preferences">
              <div className="divide-y">
                {selects.map(({ key, label, hint, options }) => (
                  <div
                    key={key}
                    className="flex items-center justify-between gap-4 py-4 first:pt-0"
                  >
                    <div>
                      <p className="text-sm font-semibold">{label}</p>
                      <p className="text-muted-foreground text-xs">{hint}</p>
                    </div>
                    <Select
                      value={preferences[key]}
                      onValueChange={(value) =>
                        setPreferences({ [key]: value } as Partial<AppearancePreferences>)
                      }
                    >
                      <SelectTrigger aria-label={label} className="w-40">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent position="popper" align="end">
                        {options.map(([value, text]) => (
                          <SelectItem key={value} value={value}>
                            {text}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ))}
                {toggles.map(({ key, label, hint }) => (
                  <label
                    key={key}
                    className="flex cursor-pointer items-center justify-between gap-4 py-4 last:pb-0"
                  >
                    <span>
                      <span className="block text-sm font-semibold">{label}</span>
                      <span className="text-muted-foreground block text-xs">{hint}</span>
                    </span>
                    <Checkbox
                      checked={preferences[key]}
                      onCheckedChange={(checked) => setPreferences({ [key]: checked === true })}
                    />
                  </label>
                ))}
              </div>
            </SectionCard>
          </div>

          <div className="xl:sticky xl:top-22">
            <AppearancePreview />
          </div>
        </div>
      )}
    </PageContainer>
  );
}
