"use client";

import { Package } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";

/** Images are links to any host, so next/image (which needs a host list) is not used. */
export function EquipmentImage({ src, className }: { src: string | null; className?: string }) {
  const [broken, setBroken] = useState<string | null>(null);
  const box = cn("bg-secondary size-11 shrink-0 rounded-md", className);

  if (!src || broken === src) {
    return (
      <span aria-hidden className={cn(box, "text-muted-foreground grid place-items-center")}>
        <Package className="size-1/2" />
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      referrerPolicy="no-referrer"
      className={cn(box, "object-cover")}
      onError={() => setBroken(src)}
    />
  );
}
