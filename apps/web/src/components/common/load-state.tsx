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
      <div className="panel space-y-3 p-4">
        <Skeleton className="h-9 max-w-sm" />
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} className="h-11" />
        ))}
      </div>
    </div>
  );
}
