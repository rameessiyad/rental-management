"use client";

import { useState, type ReactNode } from "react";
import { SubmitButton } from "@/components/auth/submit-button";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export interface Confirmation {
  title: string;
  description: ReactNode;
  action: string;
  run: () => Promise<void>;
}

/** Asks before an action that takes something away. Open while `request` is set. */
export function ConfirmDialog({
  request,
  onClose,
}: {
  request: Confirmation | null;
  onClose: () => void;
}) {
  const [pending, setPending] = useState(false);

  async function confirm() {
    setPending(true);
    await request?.run();
    setPending(false);
    onClose();
  }

  return (
    <Dialog open={Boolean(request)} onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{request?.title}</DialogTitle>
          <DialogDescription>{request?.description}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" disabled={pending} onClick={onClose}>
            Cancel
          </Button>
          <SubmitButton type="button" size="default" pending={pending} onClick={confirm}>
            {request?.action}
          </SubmitButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
