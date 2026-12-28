import { FormAlert } from "@/components/auth/form-alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

/** Shown until a page's data arrives: a skeleton, or the reason it could not. */
export function LoadState({ error, onRetry }: { error: string | null; onRetry: () => void }) {
  if (error) {
    return (
      <FormAlert tone="error">
        {error}{" "}
        <Button variant="link" className="h-auto p-0" onClick={onRetry}>
          Try again
        </Button>
      </FormAlert>
    );
  }
  return (
    <div role="status" className="space-y-3">
      <span className="sr-only">Loading</span>
      <Skeleton className="h-10" />
      <Skeleton className="h-64" />
    </div>
  );
}
