import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { BookingRule, Unit } from "../lib/types";
import { formatCurrency } from "../lib/format";
import { getActiveUnits, getBookingRules } from "../lib/db";
import { dayTourTierLines, guestTierLines } from "../lib/pricing";
import { buttonClass, linkBase } from "../components/ui/buttonStyles";
import { Skeleton } from "../components/ui/Skeleton";
import { StayImage } from "../components/public/StayImage";
import { UnitCard } from "../components/public/UnitCard";
import { Head } from "../components/ui/Head";
import poolPhoto from "../assets/pool.webp";
import heroPhoto from "../assets/unit-g-studio.webp";
import {
  CHECK_IN_TIME,
  CHECK_OUT_TIME,
  CLEANING_FEE,
  SECURITY_DEPOSIT,
  STAY_HOURS,
} from "@/lib/policies";
import { Plus } from "lucide-react";
import { siteJsonLd } from "@/lib/seo";
import { SITE_URL } from "@/lib/siteUrl";

/** One entry per distinct price list, so identical rooms are listed once. */
function rateGroups(units: Unit[], lines: (unit: Unit) => string[]) {
  const groups = new Map<string, { names: string[]; lines: string[] }>();
  for (const unit of units) {
    const tiers = lines(unit);
    if (!tiers.length) continue;
    const key = tiers.join("|");
    const group = groups.get(key) ?? { names: [], lines: tiers };
    group.names.push(unit.name);
    groups.set(key, group);
  }
  return [...groups.values()];
}

export default function Landing() {
  const [rules, setRules] = useState<BookingRule | null>(null);
  // null while loading.
  const [units, setUnits] = useState<Unit[] | null>(null);

  useEffect(() => {
    let mounted = true;
    getBookingRules()
      .then((bookingRules) => {
        if (mounted) setRules(bookingRules);
      })
      // The defaults below cover a failed load.
      .catch(() => undefined);
    getActiveUnits()
      .then((rows) => {
        // Simulated study units stay on /units but not on the landing page.
        if (mounted)
          setUnits(rows.filter((unit) => !/\(demo\)/i.test(unit.name)));
      })
      .catch(() => {
        if (mounted) setUnits([]);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const minimumAdvanceDays = Math.max(1, rules?.min_advance_days ?? 1);
  const depositAmount = rules?.deposit_amount ?? 1000;

  return (
    <>
      <Head
        title="Home"
        description="A welcoming stay in the Philippines — find a comfortable place for your next visit at GilMars StaySync."
        jsonLd={siteJsonLd(SITE_URL)}
      />
      <div className="bg-paper">
        <p className="bg-mango-light px-4 py-2 text-center text-sm text-brand-dark">
          {formatCurrency(depositAmount)} non-refundable down payment is needed
          to confirm your stay.
        </p>
        <section className="relative isolate flex min-h-[36rem] flex-col overflow-hidden bg-paper lg:min-h-[85svh]">
          <div className="hero-photo absolute inset-0">
            <StayImage
              src={heroPhoto}
              alt=""
              priority
              className="size-full rounded-none"
            />
          </div>
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-linear-to-t from-hero-scrim via-hero-scrim/60 to-hero-scrim/40"
          />
          <div className="relative mx-auto flex w-full max-w-7xl flex-1 flex-col justify-center px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
            <div className="mx-auto max-w-3xl text-center">
              <h1 className="text-4xl text-on-band sm:text-5xl lg:text-display">
                A little more room to feel at home.
              </h1>
              <p className="mx-auto mt-4 max-w-md text-lg text-on-band">
                GilMars stays, booked directly with the team. Pick your dates,
                pay the down payment, and we’ll confirm with you.
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <Link
                  to="/units"
                  className={buttonClass(
                    "primary",
                    "focus-visible:ring-2 focus-visible:ring-white",
                  )}
                >
                  Our rooms
                </Link>
                <Link
                  to="/inquire"
                  className={`${linkBase} border border-on-band/70 bg-hero-scrim/40 text-on-band hover:border-on-band hover:bg-hero-scrim/70 focus-visible:ring-2 focus-visible:ring-white`}
                >
                  Inquire now
                </Link>
              </div>
            </div>
          </div>
        </section>

        <section aria-labelledby="units-heading" className="bg-paper">
          <div className="reveal mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2
                  id="units-heading"
                  className="text-3xl text-brand-dark sm:text-4xl"
                >
                  Our rooms
                </h2>
                <p className="mt-3 max-w-md text-ink-muted">
                  Overnight stays and day tours, with the price for your group.
                </p>
              </div>
              <Link to="/units" className={buttonClass("secondary")}>
                Check available dates
              </Link>
            </div>
            {units === null ? (
              <Skeleton
                className="mt-8 aspect-card w-full max-w-2xl rounded-card"
                label="Loading rooms"
              />
            ) : (
              <ul className="mt-8 grid gap-8 md:grid-cols-12 md:items-start">
                {units.map((unit, index) => (
                  <UnitCard
                    key={unit.id}
                    unit={unit}
                    to={`/units/${unit.id}`}
                    compact
                    className={
                      index % 2 ? "md:col-span-5 md:mt-16" : "md:col-span-7"
                    }
                  />
                ))}
              </ul>
            )}
          </div>
        </section>

        <div className="border-y border-edge-warm bg-mango-light">
          <section
            aria-labelledby="steps-heading"
            className="reveal mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20"
          >
            <div>
              <h2
                id="steps-heading"
                className="text-3xl text-brand-dark sm:text-4xl"
              >
                A simple way to book
              </h2>
              <ol className="mt-10 grid gap-8 md:grid-cols-3 md:gap-10">
                {[
                  {
                    title: "Choose your dates",
                    text: `Select your dates and an available room, kindly at least ${minimumAdvanceDays} ${minimumAdvanceDays === 1 ? "day" : "days"} ahead.`,
                  },
                  {
                    title: "Review and accept",
                    text: "Check the price breakdown and accept the booking agreement and privacy policy.",
                  },
                  {
                    title: "Pay the down payment",
                    text: "Pay by GCash QR or bank transfer and send the reference number. We confirm once we verify it.",
                  },
                ].map((step, index) => (
                  <li
                    key={step.title}
                    className="border-t-2 border-edge-warm pt-4 md:[&:nth-child(2)]:mt-10 md:[&:nth-child(3)]:mt-20"
                  >
                    <span
                      aria-hidden="true"
                      className="font-heading text-6xl tabular-nums text-action"
                    >
                      {index + 1}
                    </span>
                    <h3 className="mt-3 text-2xl text-brand-dark">
                      {step.title}
                    </h3>
                    <p className="mt-2 max-w-sm text-ink-muted">{step.text}</p>
                  </li>
                ))}
              </ol>
            </div>
          </section>
        </div>

        <div className="border-y border-edge-warm bg-paper">
          <section
            aria-labelledby="pool-heading"
            className="reveal mx-auto grid max-w-7xl gap-10 px-4 py-16 sm:px-6 md:grid-cols-12 md:items-center md:gap-12 lg:px-8 lg:py-20"
          >
            <StayImage
              src={poolPhoto}
              alt="The pool beside the residential building, with the clubhouse and loungers"
              ratio="tall"
              className="rounded-image md:order-2 md:col-span-5"
            />
            <div className="md:order-1 md:col-span-7">
              <h2
                id="pool-heading"
                className="text-3xl text-brand-dark sm:text-4xl"
              >
                Pool access
              </h2>
              <p className="mt-3 max-w-md text-ink-muted">
                Every stay includes use of the building pool.
              </p>
              <dl className="mt-8 border-t-2 border-edge-warm pt-5">
                <dt className="text-sm font-medium text-ink-muted">
                  Pool hours
                </dt>
                <dd className="mt-1 font-heading text-3xl tabular-nums text-brand-dark sm:text-4xl">
                  6:00 AM – 10:00 PM
                </dd>
              </dl>
              <dl className="mt-6 grid gap-x-8 sm:grid-cols-2">
                {[
                  { term: "Pool pass", text: "Good for one day only." },
                  {
                    term: "Swimwear",
                    text: "Bring non-cotton clothes for swimming.",
                  },
                  { term: "Food", text: "No eating at the pool area." },
                  {
                    term: "Children",
                    text: "Floaties are available for children under 4 ft.",
                  },
                ].map((rule) => (
                  <div
                    key={rule.term}
                    className="border-t border-edge-warm py-4"
                  >
                    <dt className="font-medium text-brand-dark">{rule.term}</dt>
                    <dd className="mt-1 text-ink-muted">{rule.text}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </section>
        </div>

        <div className="border-t border-edge-warm bg-mango-light">
          <section
            aria-labelledby="faq-heading"
            className="reveal mx-auto grid max-w-7xl gap-8 px-4 py-16 sm:px-6 md:grid-cols-12 md:gap-12 lg:px-8 lg:py-20"
          >
            <div className="md:col-span-4 md:self-start">
              <h2
                id="faq-heading"
                className="text-3xl text-brand-dark sm:text-4xl"
              >
                Essential guest information
              </h2>
              <p className="mt-3 max-w-xs text-ink-muted">
                Rates, fixed costs and times for overnight stays and day tours.
              </p>
            </div>
            <div className="space-y-6 md:col-span-8">
              <div className="grid gap-6 sm:grid-cols-2">
                {[
                  {
                    title: "Overnight stay",
                    hours: STAY_HOURS.overnight,
                    groups: rateGroups(units ?? [], guestTierLines),
                  },
                  {
                    title: "Day tour",
                    hours: STAY_HOURS.day_tour,
                    groups: rateGroups(units ?? [], dayTourTierLines),
                  },
                ].map((rate) => (
                  <div
                    key={rate.title}
                    className="rounded-card border border-rule bg-surface-warm p-5 shadow-soft sm:p-6"
                  >
                    <h3 className="text-2xl text-brand-dark">{rate.title}</h3>
                    <p className="mt-1 text-sm text-ink-muted">{rate.hours}</p>
                    {rate.groups.map((group) => (
                      <div key={group.names.join()} className="mt-4">
                        {rate.groups.length > 1 && (
                          <p className="text-sm font-medium text-brand-dark">
                            {group.names.join(", ")}
                          </p>
                        )}
                        <ul className="space-y-1 tabular-nums text-ink">
                          {group.lines.map((line) => (
                            <li key={line}>{line}</li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
              <dl className="grid divide-y divide-rule rounded-card border border-rule bg-surface-warm shadow-soft sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                {[
                  {
                    term: "Down payment",
                    value: formatCurrency(depositAmount),
                    note: "Non-refundable",
                  },
                  {
                    term: "Check-in",
                    value: CHECK_IN_TIME,
                    note: "From this time",
                  },
                  {
                    term: "Check-out",
                    value: CHECK_OUT_TIME,
                    note: "By this time",
                  },
                ].map((fact) => (
                  <div key={fact.term} className="p-5 sm:p-6">
                    <dt className="text-sm font-medium text-ink-muted">
                      {fact.term}
                    </dt>
                    <dd className="mt-1 font-heading text-2xl tabular-nums text-brand-dark sm:text-3xl">
                      {fact.value}
                    </dd>
                    <dd className="mt-1 text-sm text-ink-muted">{fact.note}</dd>
                  </div>
                ))}
              </dl>
              <div className="divide-y divide-rule rounded-card border border-rule bg-surface-warm shadow-soft">
                {[
                  {
                    q: "How does the down payment work?",
                    a: `A fixed ${formatCurrency(depositAmount)} non-refundable down payment. Pay by GCash QR or bank transfer; your dates are held after we verify it and confirm.`,
                  },
                  {
                    q: "Are there other charges?",
                    a: `A ${formatCurrency(SECURITY_DEPOSIT)} security deposit is collected at check-in and refunded at check-out. A ${formatCurrency(CLEANING_FEE)} cleaning fee applies only if the room is left dirty.`,
                  },
                ].map((item) => (
                  <details key={item.q} className="group p-5">
                    <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3 font-medium text-brand-dark">
                      {item.q}
                      <Plus
                        className="size-4 shrink-0 transition-transform duration-ui ease-ui group-open:rotate-45 motion-reduce:transform-none"
                        strokeWidth={1.5}
                      />
                    </summary>
                    <p className="mt-2 text-ink-muted">{item.a}</p>
                  </details>
                ))}
              </div>
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
