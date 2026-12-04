import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "../features/auth/useAuth";
import { roleHome } from "../features/auth/roleRedirect";
import { checkAvailability, getActiveUnits, getBookingRules } from "../lib/db";
import { addDays, dateParam, nightsBetween, todayManila } from "../lib/dates";
import { formatCurrency, formatStayDate } from "../lib/format";
import { offersDayTour, stayTotal } from "../lib/pricing";
import { Button } from "../components/ui/Button";
import { buttonClass } from "../components/ui/buttonStyles";
import { Card } from "../components/ui/Card";
import { EmptyState } from "../components/ui/EmptyState";
import { PageHeader } from "../components/ui/PageHeader";
import { Skeleton } from "../components/ui/Skeleton";
import { DateRangePicker } from "../components/public/DateRangePicker";
import { StayTypeToggle } from "../components/public/StayTypeToggle";
import { UnitCard } from "../components/public/UnitCard";
import type { BookingRule, Unit } from "../lib/types";

export default function UnitsList() {
  const { user } = useAuth();
  // The search lives in the URL, so going back from a stay keeps it.
  const [searchParams, setSearchParams] = useSearchParams();
  const [units, setUnits] = useState<Unit[]>([]);
  const [rules, setRules] = useState<BookingRule | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const dayTour = searchParams.get("type") === "day_tour";
  const checkIn = dateParam(searchParams.get("check_in"));
  const checkOut =
    dayTour && checkIn
      ? addDays(checkIn, 1)
      : dateParam(searchParams.get("check_out"));

  function setSearch(nextIn: string, nextOut: string, nextDayTour: boolean) {
    const query = new URLSearchParams();
    if (nextIn) query.set("check_in", nextIn);
    if (nextIn && (nextDayTour || nextOut))
      query.set("check_out", nextDayTour ? addDays(nextIn, 1) : nextOut);
    if (nextDayTour) query.set("type", "day_tour");
    setSearchParams(query, { replace: true });
  }

  useEffect(() => {
    let mounted = true;
    Promise.all([getActiveUnits(), getBookingRules()])
      .then(([unitRows, bookingRules]) => {
        if (!mounted) return;
        setUnits(unitRows);
        setRules(bookingRules);
      })
      .catch((reason: unknown) => {
        if (mounted)
          setError(
            reason instanceof Error
              ? "We couldn’t load the stays. Please try again."
              : "Something went wrong while loading the stays.",
          );
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [retry]);

  const minAdvanceDays = Math.max(1, rules?.min_advance_days ?? 1);
  const minDate = addDays(todayManila(), minAdvanceDays);
  const maxDate = addDays(todayManila(), rules?.max_advance_days ?? 365);
  const maxNights = rules?.max_stay_nights ?? 30;
  const nights = checkIn && checkOut ? nightsBetween(checkIn, checkOut) : 0;
  const rangeKey =
    rules &&
    nights > 0 &&
    nights <= maxNights &&
    checkIn >= minDate &&
    checkIn <= maxDate
      ? `${checkIn}:${checkOut}:${dayTour ? "day_tour" : "overnight"}`
      : "";

  // Ask the database which stays are free for the chosen dates. A failed check
  // leaves that stay listed; its own page checks again.
  const [result, setResult] = useState<{
    key: string;
    taken: string[];
    failed: boolean;
  } | null>(null);
  useEffect(() => {
    if (!rangeKey || !units.length) return;
    let mounted = true;
    const [start, end, type] = rangeKey.split(":") as [
      string,
      string,
      "overnight" | "day_tour",
    ];
    void Promise.allSettled(
      units.map((unit) => checkAvailability(unit.id, start, end, type)),
    ).then((checks) => {
      if (!mounted) return;
      setResult({
        key: rangeKey,
        taken: units
          .filter((_, index) => {
            const check = checks[index];
            return check?.status === "fulfilled" && !check.value;
          })
          .map((unit) => unit.id),
        failed: checks.some((check) => check.status === "rejected"),
      });
    });
    return () => {
      mounted = false;
    };
  }, [units, rangeKey, retry]);

  const checking = Boolean(rangeKey) && result?.key !== rangeKey;
  const shownUnits = units.filter(
    (unit) =>
      (!dayTour || offersDayTour(unit)) &&
      !(rangeKey && result?.key === rangeKey && result.taken.includes(unit.id)),
  );
  const queryString = searchParams.size ? `?${searchParams.toString()}` : "";
  const retryLoad = () => {
    setError(null);
    setLoading(true);
    setRetry((value) => value + 1);
  };

  return (
    <div className="min-h-[70vh] bg-paper px-4 py-8 sm:px-6 sm:py-12 lg:px-8 lg:py-16">
      <div className="reveal mx-auto max-w-7xl space-y-8 lg:space-y-10">
        <PageHeader
          title="Find your stay"
          breadcrumbs={[
            { label: "Home", href: "/" },
            { label: "Choose a room" },
          ]}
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

        {rules && (
          <Card className="space-y-5 p-4 shadow-raised sm:p-6">
            <h2 className="font-heading text-2xl text-brand-dark">
              Start with your dates
            </h2>
            <StayTypeToggle
              dayTour={dayTour}
              onChange={(next) => setSearch(checkIn, "", next)}
            />
            <DateRangePicker
              checkIn={checkIn}
              checkOut={checkOut}
              minDate={minDate}
              minAdvanceDays={minAdvanceDays}
              maxDate={maxDate}
              maxNights={dayTour ? 1 : maxNights}
              onChange={(nextIn, nextOut) =>
                setSearch(nextIn, nextOut, dayTour)
              }
            />
          </Card>
        )}

        {error ? (
          <EmptyState
            headingLevel={2}
            title="The stays didn’t load"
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
            description="There aren’t any active stays to browse right now."
            action={
              <Button variant="outline" onClick={retryLoad}>
                Check again
              </Button>
            }
          />
        ) : checking ? (
          <p role="status" className="text-sm text-ink-muted">
            Checking which stays are free…
          </p>
        ) : shownUnits.length === 0 ? (
          <EmptyState
            headingLevel={2}
            title={
              dayTour && !rangeKey
                ? "No stay offers day tours yet"
                : "No stay is free on those dates"
            }
            description="Try another date or switch the type of stay."
            action={
              <Button
                variant="outline"
                onClick={() => setSearch("", "", false)}
              >
                Clear the search
              </Button>
            }
          />
        ) : (
          <div className="space-y-4">
            <p aria-live="polite" className="text-sm text-ink-muted">
              {rangeKey
                ? `${shownUnits.length} ${shownUnits.length === 1 ? "stay is" : "stays are"} free ${dayTour ? `on ${formatStayDate(checkIn)}` : `from ${formatStayDate(checkIn)} to ${formatStayDate(checkOut)}`}.`
                : "Choose your dates above to see which stays are free."}
              {rangeKey &&
                result?.failed &&
                " Some stays couldn’t be checked; open one to check it."}
            </p>
            <div className="grid gap-6 md:grid-cols-2 md:gap-10">
              {shownUnits.map((unit) => (
                <UnitCard
                  key={unit.id}
                  as="article"
                  headingLevel={2}
                  unit={unit}
                  to={`/units/${unit.id}${queryString}`}
                >
                  {rangeKey && (
                    <p className="text-sm font-semibold tabular-nums text-brand-dark">
                      {dayTour
                        ? "Day tour"
                        : `${nights} ${nights === 1 ? "night" : "nights"}`}{" "}
                      from{" "}
                      {formatCurrency(
                        stayTotal(
                          unit,
                          1,
                          dayTour ? "day_tour" : "overnight",
                          nights,
                        ),
                      )}
                    </p>
                  )}
                  {unit.description && (
                    <p className="line-clamp-2 text-sm leading-5 text-ink-muted">
                      {unit.description}
                    </p>
                  )}
                </UnitCard>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
