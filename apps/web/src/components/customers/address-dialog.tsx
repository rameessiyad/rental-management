"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  addressSchema,
  type AddressData,
  type AddressInput,
  type CustomerAddressDetail,
} from "@rental/shared";
import { useForm, useWatch } from "react-hook-form";
import { FormDialog } from "@/components/common/form-dialog";
import { AddressFields } from "@/components/customers/address-fields";
import { api } from "@/lib/api-client";
import { useSubmit } from "@/lib/use-submit";

interface AddressDialogProps {
  customerId: string;
  address: CustomerAddressDetail | null;
  onClose: () => void;
  onSaved: () => void;
}

export function AddressDialog({ customerId, address, onClose, onSaved }: AddressDialogProps) {
  const {
    register,
    control,
    handleSubmit,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<AddressInput, unknown, AddressData>({
    resolver: zodResolver(addressSchema),
    defaultValues: {
      type: address?.type ?? "BILLING",
      addressLine1: address?.addressLine1 ?? "",
      addressLine2: address?.addressLine2 ?? "",
      city: address?.city ?? "",
      state: address?.state ?? "",
      country: address?.country ?? "",
      postalCode: address?.postalCode ?? "",
      isDefaultBilling: address?.isDefaultBilling ?? false,
      isDefaultDelivery: address?.isDefaultDelivery ?? false,
    },
  });
  const [billing, delivery] = useWatch({
    control,
    name: ["isDefaultBilling", "isDefaultDelivery"],
  });
  const { failure, send } = useSubmit(setError);
  const base = `/customers/${customerId}/addresses`;

  const submit = handleSubmit((values) =>
    send(
      () => (address ? api("PATCH", `${base}/${address.id}`, values) : api("POST", base, values)),
      "Address saved",
      () => {
        onSaved();
        onClose();
      },
    ),
  );

  return (
    <FormDialog
      title={address ? "Edit address" : "Add address"}
      description="One address of each kind is the default."
      submitLabel="Save address"
      pending={isSubmitting}
      failure={failure}
      onSubmit={submit}
      onClose={onClose}
    >
      <AddressFields
        prefix="address-"
        register={register}
        error={(name) => errors[name]?.message}
        flags={{ isDefaultBilling: Boolean(billing), isDefaultDelivery: Boolean(delivery) }}
        onFlags={(flags) => {
          setValue("isDefaultBilling", flags.isDefaultBilling);
          setValue("isDefaultDelivery", flags.isDefaultDelivery);
        }}
      />
    </FormDialog>
  );
}
