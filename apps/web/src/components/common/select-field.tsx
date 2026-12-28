import type { ComponentProps } from "react";
import { fieldA11yProps, FormField } from "@/components/common/form-field";
import { NativeSelect } from "@/components/common/native-select";

type SelectFieldProps = ComponentProps<"select"> & {
  id: string;
  label: string;
  error?: string;
  options: [value: string, label: string][];
  /** The empty first choice. */
  placeholder?: string;
};

export function SelectField({
  id,
  label,
  error,
  options,
  placeholder,
  ...props
}: SelectFieldProps) {
  return (
    <FormField id={id} label={label} error={error}>
      <NativeSelect {...fieldA11yProps(id, error)} {...props}>
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </NativeSelect>
    </FormField>
  );
}
