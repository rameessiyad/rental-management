import { LogoMark } from "@/components/brand/logo";

export default function Loading() {
  return (
    <div role="status" className="grid min-h-dvh place-items-center">
      <div className="flex flex-col items-center gap-5">
        <LogoMark className="size-14" />
        <div aria-hidden className="bg-secondary h-1 w-40 overflow-hidden">
          <div className="bg-foreground animate-scan h-full w-1/3" />
        </div>
        <p className="type-overline text-muted-foreground">Loading</p>
      </div>
    </div>
  );
}
