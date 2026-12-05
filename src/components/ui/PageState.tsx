import { Button } from "./Button";
import { EmptyState } from "./EmptyState";
import { PageHeader } from "./PageHeader";
import { Skeleton } from "./Skeleton";

/** A page that is loading or failed to load keeps its title. */
export function PageState({
  title,
  error,
}: {
  title: string;
  /** Leave out while loading. */
  error?: { title: string; description?: string; onRetry: () => void };
}) {
  return (
    <section className="space-y-6">
      <PageHeader title={title} />
      {error ? (
        <EmptyState
          headingLevel={2}
          title={error.title}
          description={error.description}
          action={
            <Button variant="outline" onClick={error.onRetry}>
              Try again
            </Button>
          }
        />
      ) : (
        <Skeleton label="Loading" className="h-48 w-full rounded-card" />
      )}
    </section>
  );
}
