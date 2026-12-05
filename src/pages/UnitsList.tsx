import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../features/auth/useAuth";
import { roleHome } from "../features/auth/roleRedirect";
import { getActiveUnits } from "../lib/db";
import { Button } from "../components/ui/Button";
import { buttonClass } from "../components/ui/buttonStyles";
import { EmptyState } from "../components/ui/EmptyState";
import { PageHeader } from "../components/ui/PageHeader";
import { Skeleton } from "../components/ui/Skeleton";
import { UnitCard } from "../components/public/UnitCard";
import type { Unit } from "../lib/types";

export default function UnitsList() {
  const { user } = useAuth();
  const [units, setUnits] = useState<Unit[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let mounted = true;
    getActiveUnits()
      .then((unitRows) => {
        if (mounted) setUnits(unitRows);
      })
      .catch((reason: unknown) => {
        if (mounted)
          setError(
            reason instanceof Error
              ? "We were unable to load the stays. Please try again."
              : "The stays could not be loaded.",
          );
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [retry]);

  const retryLoad = () => {
    setError(null);
    setLoading(true);
    setRetry((value) => value + 1);
  };

  return (
    <div className="min-h-[70vh] bg-paper px-4 py-8 sm:px-6 sm:py-12 lg:px-8 lg:py-16">
      <div className="reveal mx-auto max-w-7xl space-y-8 lg:space-y-10">
        <PageHeader
          title="Our rooms"
          breadcrumbs={[{ label: "Home", href: "/" }, { label: "Our rooms" }]}
          actions={
            user ? (
              <Link
                className={buttonClass("outline")}
                to={user.role ? roleHome(user.role) : "/"}
              >
                {user.role === "guest"
                  ? "My reservations"
                  : user.role === "super_admin"
                    ? "Owner dashboard"
                    : "Workspace"}
              </Link>
            ) : undefined
          }
        />

        {error ? (
          <EmptyState
            headingLevel={2}
            title="The stays did not load"
            description={error}
            action={
              <Button variant="outline" onClick={retryLoad}>
                Try again
              </Button>
            }
          />
        ) : loading ? (
          <div
            aria-label="Loading stays"
            className="grid gap-6 md:grid-cols-2 md:gap-10"
          >
            {[1, 2].map((item) => (
              <div key={item} className="space-y-3">
                <Skeleton
                  className="aspect-card w-full rounded-card"
                  label="Loading stay photo"
                />
                <div className="space-y-3">
                  <Skeleton className="h-6 w-2/3" label="Loading stay name" />
                  <Skeleton className="h-4 w-1/2" label="Loading capacity" />
                  <Skeleton
                    className="h-10 w-full"
                    label="Loading stay details"
                  />
                </div>
              </div>
            ))}
          </div>
        ) : !units.length ? (
          <EmptyState
            headingLevel={2}
            title="No stays are available"
            description="No rooms are available at this time."
            action={
              <Button variant="outline" onClick={retryLoad}>
                Check again
              </Button>
            }
          />
        ) : (
          <div className="grid gap-6 md:grid-cols-2 md:gap-10">
            {units.map((unit) => (
              <UnitCard
                key={unit.id}
                as="article"
                headingLevel={2}
                unit={unit}
                to={`/units/${unit.id}`}
              >
                {unit.description && (
                  <p className="line-clamp-2 text-sm leading-5 text-ink-muted">
                    {unit.description}
                  </p>
                )}
              </UnitCard>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
