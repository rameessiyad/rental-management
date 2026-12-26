import { Boxes, Building2, ShieldCheck } from "lucide-react";
import { Logo } from "@/components/brand/logo";

const highlights = [
  {
    icon: Boxes,
    title: "Every asset in one place",
    description: "Know what is out, what is due back and what is ready to go.",
  },
  {
    icon: Building2,
    title: "Built for multiple branches",
    description: "One company, many locations, a single source of truth.",
  },
  {
    icon: ShieldCheck,
    title: "Your data stays yours",
    description: "Tenant isolation is designed into the database from day one.",
  },
];

export function AuthShowcase() {
  return (
    <section className="bg-brand-panel text-brand-panel-foreground relative hidden flex-col justify-between overflow-hidden p-12 lg:flex xl:p-16">
      {/* Decorative glow and grid */}
      <div
        aria-hidden
        className="absolute inset-0 bg-[radial-gradient(80%_60%_at_100%_0%,color-mix(in_srgb,var(--brand-panel-glow)_55%,transparent),transparent)]"
      />
      <div
        aria-hidden
        className="absolute inset-0 [mask-image:linear-gradient(to_bottom_right,black,transparent_70%)] bg-[linear-gradient(color-mix(in_srgb,var(--brand-panel-foreground)_7%,transparent)_1px,transparent_1px),linear-gradient(90deg,color-mix(in_srgb,var(--brand-panel-foreground)_7%,transparent)_1px,transparent_1px)] bg-[size:44px_44px]"
      />

      <Logo className="relative" />

      <div className="relative max-w-lg space-y-10">
        <div className="space-y-4">
          <p className="text-4xl leading-[1.15] font-semibold tracking-tight text-balance xl:text-[2.75rem]">
            Run your rental business with clarity.
          </p>
          <p className="text-brand-panel-muted text-base leading-relaxed">
            Equipment, bookings, customers and branches, managed together.
          </p>
        </div>

        <ul className="space-y-6">
          {highlights.map(({ icon: Icon, title, description }) => (
            <li key={title} className="flex gap-4">
              <span className="border-brand-panel-foreground/15 bg-brand-panel-foreground/10 grid size-10 shrink-0 place-items-center rounded-lg border">
                <Icon className="size-5" />
              </span>
              <div>
                <p className="text-sm font-semibold">{title}</p>
                <p className="text-brand-panel-muted mt-0.5 text-sm">{description}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>

      <p className="text-brand-panel-muted relative text-xs">Rental · Early foundation preview</p>
    </section>
  );
}
