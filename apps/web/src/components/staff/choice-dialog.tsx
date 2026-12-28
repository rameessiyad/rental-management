"use client";

import { useState } from "react";
import { SubmitButton } from "@/components/auth/submit-button";
import { FormField } from "@/components/common/form-field";
import { NativeSelect } from "@/components/common/native-select";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export interface Choice {
  title: string;
  description: string;
  label: string;
  value: string;
  options: [value: string, label: string][];
  save: (value: string) => Promise<void>;
}

/** Changes one setting of one person. Mounted only while open. */
export function ChoiceDialog({ choice, onClose }: { choice: Choice; onClose: () => void }) {
  const [value, setValue] = useState(choice.value);
  const [pending, setPending] = useState(false);

  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{choice.title}</DialogTitle>
          <DialogDescription>{choice.description}</DialogDescription>
        </DialogHeader>
        <form
          method="post"
          className="space-y-5"
          onSubmit={async (event) => {
            event.preventDefault();
            setPending(true);
            await choice.save(value);
            onClose();
          }}
        >
          <FormField id="choice" label={choice.label}>
            <NativeSelect id="choice" value={value} onChange={(e) => setValue(e.target.value)}>
              {choice.options.map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={onClose}>
              Cancel
            </Button>
            <SubmitButton size="default" pending={pending} disabled={pending || !value}>
              Save
            </SubmitButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
