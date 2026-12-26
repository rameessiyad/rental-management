import { LogoMark } from "@/components/brand/logo";

export default function Loading() {
  return (
    <div role="status" className="grid min-h-dvh place-items-center">
      <div className="flex flex-col items-center gap-4">
        <LogoMark className="size-12 animate-pulse" />
        <p className="text-muted-foreground text-sm">Loading…</p>
      </div>
    </div>
  );
}
