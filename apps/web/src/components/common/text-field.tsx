import type { ComponentProps } from "react";
import { fieldA11yProps, FormField } from "@/components/common/form-field";
import { Input } from "@/components/ui/input";

type TextFieldProps = ComponentProps<typeof Input> & {
  id: string;
  label: string;
  error?: string;
};

/** A labelled input. Spread `register()` onto it. */
export function TextField({ id, label, error, ...props }: TextFieldProps) {
  return (
    <FormField id={id} label={label} error={error}>
      <Input {...fieldA11yProps(id, error)} {...props} />
    </FormField>
  );
}
