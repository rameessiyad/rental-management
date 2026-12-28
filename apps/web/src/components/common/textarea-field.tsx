import type { ComponentProps } from "react";
import { fieldA11yProps, FormField } from "@/components/common/form-field";

type TextareaFieldProps = ComponentProps<"textarea"> & {
  id: string;
  label: string;
  error?: string;
};

export function TextareaField({ id, label, error, ...props }: TextareaFieldProps) {
  return (
    <FormField id={id} label={label} error={error}>
      <textarea
        rows={3}
        className="border-input bg-card focus-visible:border-ring focus-visible:ring-ring/20 aria-invalid:border-destructive w-full rounded-md border px-3 py-2 text-base shadow-xs outline-none focus-visible:ring-3 md:text-sm"
        {...fieldA11yProps(id, error)}
        {...props}
      />
    </FormField>
  );
}
