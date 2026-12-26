import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function PageContainer({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn("mx-auto w-full max-w-[84rem] space-y-6 px-4 py-6 sm:px-6 lg:p-8", className)}
      {...props}
    />
  );
}
