import type { InvitationCreated } from "@rental/shared";
import { toast } from "sonner";

/** Says plainly whether anything was actually sent. */
export function announceInvitation({ invitation, emailConfigured }: InvitationCreated) {
  if (emailConfigured) {
    toast.success(`Invitation sent to ${invitation.email}`);
  } else {
    toast.warning("Invitation created, but no email was sent", {
      description:
        "Email delivery needs configuration: set SMTP_URL on the API, then resend the invitation.",
      duration: 10_000,
    });
  }
}
