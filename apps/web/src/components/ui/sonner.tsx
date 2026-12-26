"use client";

import { CircleCheck, Info, LoaderCircle, OctagonX, TriangleAlert } from "lucide-react";
import { useTheme } from "next-themes";
import { Toaster as Sonner, type ToasterProps } from "sonner";

/** Toast notifications, coloured from the design tokens. */
function Toaster(props: ToasterProps) {
  const { theme = "system" } = useTheme();

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      position="bottom-right"
      icons={{
        success: <CircleCheck className="text-success size-[1.125rem]" />,
        info: <Info className="size-[1.125rem]" />,
        warning: <TriangleAlert className="text-warning size-[1.125rem]" />,
        error: <OctagonX className="text-destructive size-[1.125rem]" />,
        loading: <LoaderCircle className="size-[1.125rem] animate-spin" />,
      }}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            "flex w-full items-start gap-3 rounded-lg border bg-popover p-4 text-sm text-popover-foreground shadow-lg font-sans",
          title: "font-semibold",
          description: "text-muted-foreground",
        },
      }}
      {...props}
    />
  );
}

export { Toaster };
