import { cn } from "@/lib/utils";

const highlights = [
  {
    title: "Every asset in one place",
    description: "Know what is out, what is due back and what is ready to go.",
  },
  {
    title: "Built for multiple branches",
    description: "One company, many locations, a single source of truth.",
  },
  {
    title: "Your data stays yours",
    description: "Tenant isolation is designed into the database from day one.",
  },
];

export function AuthShowcase({ compact }: { compact?: boolean }) {
  return (
    <section className="bg-showcase text-showcase-foreground hidden flex-col justify-between lg:flex">
      <div
        className={cn(
          "flex flex-1 flex-col justify-center gap-14",
          compact ? "p-8 xl:p-12 2xl:p-20" : "p-12 xl:p-20",
        )}
      >
        <p
          className={cn(
            "type-display max-w-2xl text-balance",
            // Scaled to the narrower panel.
            compact && "lg:text-[clamp(2.25rem,3.6vw,4.5rem)]",
          )}
        >
          Know where every machine is.
        </p>

        <ol className="border-showcase-line max-w-xl border-t-2">
          {highlights.map(({ title, description }, index) => (
            <li key={title} className="border-showcase-line/25 flex gap-6 border-b py-4">
              <span className="type-figure pt-1 text-sm">0{index + 1}</span>
              <div>
                <p className="font-bold">{title}</p>
                <p className="text-showcase-muted text-sm">{description}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
      <div aria-hidden className="stripes text-showcase-line h-5" />
    </section>
  );
}
