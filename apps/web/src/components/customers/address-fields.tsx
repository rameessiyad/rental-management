"use client";

import { ADDRESS_TYPES } from "@rental/shared";
import { useMemo } from "react";
import type { UseFormRegisterReturn } from "react-hook-form";
import { SelectField } from "@/components/common/select-field";
import { TextField } from "@/components/common/text-field";
import { Checkbox } from "@/components/ui/checkbox";
import { addressTypeLabels } from "@/lib/customers";
import { countryOptions } from "@/lib/intl";

type Name = "type" | "addressLine1" | "addressLine2" | "country" | "state" | "city" | "postalCode";

export interface DefaultFlags {
  isDefaultBilling: boolean;
  isDefaultDelivery: boolean;
}

interface AddressFieldsProps {
  /** Keeps ids unique when several addresses are on screen. */
  prefix: string;
  register: (name: Name) => UseFormRegisterReturn;
  error: (name: Name) => string | undefined;
  flags: DefaultFlags;
  onFlags: (flags: DefaultFlags) => void;
}

/** One address, shared by the new-customer form and the address dialog. */
export function AddressFields({ prefix, register, error, flags, onFlags }: AddressFieldsProps) {
  const countries = useMemo(() => countryOptions(), []);
  const both = flags.isDefaultBilling && flags.isDefaultDelivery;

  const text = (name: Name, label: string) => (
    <TextField id={`${prefix}${name}`} label={label} error={error(name)} {...register(name)} />
  );
  const check = (label: string, checked: boolean, change: (on: boolean) => void) => (
    <label className="flex cursor-pointer items-center gap-2.5 text-sm font-semibold">
      <Checkbox checked={checked} onCheckedChange={(value) => change(value === true)} />
      {label}
    </label>
  );

  return (
    <div className="space-y-4">
      <div className="grid items-start gap-4 sm:grid-cols-2">
        <SelectField
          id={`${prefix}type`}
          label="Address type"
          options={ADDRESS_TYPES.map((type) => [type, addressTypeLabels[type]])}
          {...register("type")}
        />
        <SelectField
          id={`${prefix}country`}
          label="Country"
          placeholder="Select a country"
          options={countries.map(({ code, name }) => [code, name])}
          error={error("country")}
          {...register("country")}
        />
        {text("addressLine1", "Address line 1")}
        {text("addressLine2", "Address line 2")}
        {text("city", "City")}
        {text("state", "State")}
        {text("postalCode", "Postal code")}
      </div>
      <div className="flex flex-wrap gap-x-6 gap-y-3">
        {check("Same address for billing and delivery", both, (on) =>
          onFlags({ isDefaultBilling: on || flags.isDefaultBilling, isDefaultDelivery: on }),
        )}
        {!both && (
          <>
            {check("Default billing address", flags.isDefaultBilling, (on) =>
              onFlags({ ...flags, isDefaultBilling: on }),
            )}
            {check("Default delivery address", flags.isDefaultDelivery, (on) =>
              onFlags({ ...flags, isDefaultDelivery: on }),
            )}
          </>
        )}
      </div>
    </div>
  );
}
