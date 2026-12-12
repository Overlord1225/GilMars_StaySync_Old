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
import { Card } from "../components/ui/Card";
import { displayUnitName, formatCurrency } from "../lib/format";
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
              ? "We were unable to load the units. Please try again."
              : "The units could not be loaded.",
          );
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [retry]);

  // Units with photos get a card; the rest are listed compactly below them.
  const pictured = units.filter((unit) => unit.image_urls.length > 0);
  const others = units.filter((unit) => unit.image_urls.length === 0);

  const retryLoad = () => {
    setError(null);
    setLoading(true);
    setRetry((value) => value + 1);
  };

  return (
    <div className="min-h-[70vh] bg-paper px-4 py-8 sm:px-6 sm:py-12 lg:px-8 lg:py-16">
      <div className="reveal mx-auto max-w-7xl space-y-8 lg:space-y-10">
        <PageHeader
          title="Our units"
          actions={
            user ? (
              <Link
                // The desktop header already links a guest to reservations.
                className={buttonClass(
                  "outline",
                  user.role === "guest" ? "md:hidden" : "",
                )}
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
            title="The units did not load"
            description={error}
            action={
              <Button variant="outline" onClick={retryLoad}>
                Try again
              </Button>
            }
          />
        ) : loading ? (
          <div
            aria-label="Loading units"
            className="grid gap-6 md:grid-cols-2 md:gap-10"
          >
            {[1, 2].map((item) => (
              <div key={item} className="space-y-3">
                <Skeleton
                  className="aspect-card w-full rounded-card"
                  label="Loading unit photo"
                />
                <div className="space-y-3">
                  <Skeleton className="h-6 w-2/3" label="Loading unit name" />
                  <Skeleton className="h-4 w-1/2" label="Loading capacity" />
                  <Skeleton
                    className="h-10 w-full"
                    label="Loading unit details"
                  />
                </div>
              </div>
            ))}
          </div>
        ) : !units.length ? (
          <EmptyState
            headingLevel={2}
            title="No units are available"
            description="No units are available at this time."
            action={
              <Button variant="outline" onClick={retryLoad}>
                Check again
              </Button>
            }
          />
        ) : (
          <div className="space-y-10">
            <div className="grid gap-6 md:grid-cols-2 md:gap-10">
              {pictured.map((unit) => (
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
            {others.length > 0 && (
              <section aria-labelledby="more-units-heading">
                <h2
                  id="more-units-heading"
                  className="text-2xl text-brand-dark"
                >
                  More units
                </h2>
                <Card padded={false} className="mt-4">
                  <ul className="divide-y divide-rule">
                    {others.map((unit) => (
                      <li key={unit.id}>
                        <Link
                          to={`/units/${unit.id}`}
                          className="flex min-h-11 flex-wrap items-center justify-between gap-x-6 gap-y-1 p-4 transition-colors duration-ui ease-ui hover:bg-brand-light/40 sm:px-5"
                        >
                          <span>
                            <span className="block font-medium text-brand-dark">
                              {displayUnitName(unit.name)}
                            </span>
                            {unit.description && (
                              <span className="block text-sm text-ink-muted">
                                {unit.description}
                              </span>
                            )}
                          </span>
                          <span className="text-sm tabular-nums text-ink">
                            From {formatCurrency(unit.price_per_night)} / night
                            · up to {unit.capacity}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </Card>
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
