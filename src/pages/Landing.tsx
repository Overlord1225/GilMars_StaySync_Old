import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { BookingRule, Unit } from "../lib/types";
import { displayUnitName, formatCurrency } from "../lib/format";
import { getActiveUnits, getBookingRules } from "../lib/db";
import { dayTourRate, nightlyRate, offersDayTour } from "../lib/pricing";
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
  DEFAULT_DOWN_PAYMENT,
  BUSINESS_LOCATION,
  MAPS_URL,
} from "@/lib/policies";
import { MapPin } from "lucide-react";
import { siteJsonLd } from "@/lib/seo";
import { SITE_URL } from "@/lib/siteUrl";

const GUEST_ROWS = [
  { label: "1–2 guests", guests: 2 },
  { label: "3 guests", guests: 3 },
  { label: "4 guests", guests: 4 },
];

/** One table per distinct price list, so identical rooms share a table. */
function rateTables(units: Unit[]) {
  const tables = new Map<
    string,
    {
      names: string[];
      rows: { label: string; overnight: string; dayTour: string }[];
    }
  >();
  for (const unit of units) {
    const money = (amount: number | null, offered = true) =>
      offered && amount != null ? formatCurrency(amount) : "Not offered";
    const rows = GUEST_ROWS.map(({ label, guests }) => ({
      label,
      overnight: formatCurrency(nightlyRate(unit, guests)),
      dayTour: money(dayTourRate(unit, guests), offersDayTour(unit)),
    }));
    if (unit.extra_guest_fee != null)
      rows.push({
        label: "Each guest beyond 4",
        overnight: `+${formatCurrency(unit.extra_guest_fee)}`,
        dayTour:
          offersDayTour(unit) && unit.day_tour_extra_guest_fee != null
            ? `+${formatCurrency(unit.day_tour_extra_guest_fee)}`
            : "Not offered",
      });
    const key = JSON.stringify(rows);
    const table = tables.get(key) ?? { names: [], rows };
    table.names.push(unit.name);
    tables.set(key, table);
  }
  return [...tables.values()];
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
        // Only the two GilMars rooms are featured here.
        if (mounted) setUnits(rows.filter((unit) => unit.is_protected));
      })
      .catch(() => {
        if (mounted) setUnits([]);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const minimumAdvanceDays = Math.max(1, rules?.min_advance_days ?? 1);
  const depositAmount = rules?.deposit_amount ?? DEFAULT_DOWN_PAYMENT;
  const fromPrice = units?.length
    ? Math.min(...units.map((unit) => unit.price_per_night))
    : null;

  return (
    <>
      <Head
        title="Home"
        description="Overnight stays and day tours at GilMars, booked directly through StaySync."
        jsonLd={siteJsonLd(SITE_URL)}
      />
      <div className="bg-paper">
        <section className="mx-auto grid max-w-7xl gap-10 px-4 pb-6 pt-10 sm:px-6 lg:grid-cols-12 lg:items-center lg:gap-12 lg:px-8 lg:pb-8 lg:pt-12">
          <div className="lg:col-span-5">
            <h1 className="text-4xl text-brand-dark sm:text-5xl lg:text-display">
              A little more room to feel at home.
            </h1>
            <p className="mt-5 max-w-md text-lg text-ink-muted">
              GilMars units for overnight stays and day tours, booked directly
              with our team.
            </p>
            {fromPrice !== null && (
              <p className="mt-6 inline-block border-b-2 border-mango font-heading text-2xl tabular-nums text-brand-dark">
                <span className="font-sans text-sm text-ink-muted">
                  Overnight from{" "}
                </span>
                {formatCurrency(fromPrice)}
                <span className="font-sans text-sm text-ink-muted">
                  {" "}
                  / night
                </span>
              </p>
            )}
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
              <Link to="/units" className={buttonClass("primary")}>
                See our units
              </Link>
              <Link
                to="/inquire"
                className="inline-flex min-h-11 items-center font-medium text-brand underline"
              >
                Ask a question first
              </Link>
            </div>
            <p className="mt-2 text-sm text-ink-muted">
              No account is needed to send a question.
            </p>
            <p className="mt-6 flex items-start gap-2 text-sm text-ink-muted">
              <MapPin
                aria-hidden="true"
                className="mt-0.5 size-4 shrink-0 text-brand"
                strokeWidth={1.5}
              />
              <span>
                {BUSINESS_LOCATION}.{" "}
                <a
                  href={MAPS_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="font-medium text-brand underline"
                >
                  Open in Google Maps
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              </span>
            </p>
          </div>
          <figure className="lg:col-span-7">
            <StayImage
              src={heroPhoto}
              alt="The Building G studio: a double bed with a pull-out bed, and a four-seat dining table"
              ratio="hero"
              priority
              className="w-full rounded-image shadow-raised"
            />
            <figcaption className="mt-3 text-sm text-ink-muted">
              The studio in Building G, Unit 530.
            </figcaption>
          </figure>
        </section>

        <section aria-labelledby="units-heading" className="bg-paper">
          <div className="reveal mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2
                  id="units-heading"
                  className="text-3xl text-brand-dark sm:text-4xl"
                >
                  Our units
                </h2>
              </div>
            </div>
            {units?.length === 0 && (
              <p className="mt-8 text-ink-muted">
                The units did not load here.{" "}
                <Link to="/units" className="font-medium text-brand underline">
                  See our units
                </Link>
                .
              </p>
            )}
            {units === null ? (
              <Skeleton
                className="mt-8 aspect-card w-full max-w-2xl rounded-card"
                label="Loading units"
              />
            ) : (
              <ul className="mt-8 grid gap-8 md:grid-cols-2 md:gap-10">
                {units.map((unit) => (
                  <UnitCard key={unit.id} unit={unit} to={`/units/${unit.id}`}>
                    {unit.description && (
                      <p className="text-sm leading-6 text-ink-muted">
                        {firstSentence(unit.description)}
                      </p>
                    )}
                  </UnitCard>
                ))}
              </ul>
            )}
          </div>
        </section>

        <div className="border-y border-edge-warm bg-mango-light">
          <section
            aria-labelledby="rates-heading"
            className="reveal mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20"
          >
            <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2">
              <h2
                id="rates-heading"
                className="text-3xl text-brand-dark sm:text-4xl"
              >
                Overnight or day tour
              </h2>
              <Link
                to="/help"
                className="inline-flex min-h-11 items-center font-medium text-brand underline"
              >
                Read the FAQ
              </Link>
            </div>
            <DayClock />
            <div className="mt-12 grid gap-10 lg:grid-cols-12 lg:gap-16">
              <div className="space-y-10 lg:col-span-7">
                {units === null && (
                  <Skeleton
                    className="h-56 w-full rounded-card"
                    label="Loading rates"
                  />
                )}
                {rateTables(units ?? []).map((table) => (
                  <table
                    key={table.names.join()}
                    className="w-full table-fixed text-left tabular-nums"
                  >
                    <caption className="sr-only">
                      Rates for {table.names.join(" and ")}
                    </caption>
                    <thead>
                      <tr className="border-b border-edge-warm align-top">
                        <th scope="col" className="w-2/5 py-3 pr-2">
                          <span className="sr-only">Guests</span>
                        </th>
                        {[
                          {
                            name: "Overnight",
                            hours: `${CHECK_IN_TIME} to ${CHECK_OUT_TIME}`,
                          },
                          { name: "Day tour", hours: STAY_HOURS.day_tour },
                        ].map((column) => (
                          <th
                            key={column.name}
                            scope="col"
                            className="py-3 pr-2"
                          >
                            <span className="block font-heading text-xl text-brand-dark">
                              {column.name}
                            </span>
                            <span className="block text-sm font-normal text-ink-muted">
                              {column.hours}
                            </span>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {table.rows.map((row) => (
                        <tr
                          key={row.label}
                          className="border-b border-edge-warm"
                        >
                          <th
                            scope="row"
                            className="py-3 pr-2 font-normal text-ink-muted"
                          >
                            {row.label}
                          </th>
                          <td className="py-3 pr-2 text-lg text-ink">
                            {row.overnight}
                          </td>
                          <td className="py-3 text-lg text-ink">
                            {row.dayTour}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ))}
              </div>
              <div className="lg:col-span-5">
                <h3 className="text-2xl text-brand-dark">Fees</h3>
                <dl className="mt-3 border-t-2 border-edge-warm">
                  {[
                    {
                      term: "Down payment",
                      amount: depositAmount,
                      note: "Non-refundable. Holds your dates once GilMars verifies it.",
                    },
                    {
                      term: "Security deposit",
                      amount: SECURITY_DEPOSIT,
                      note: "Collected at check-in and refunded at check-out.",
                    },
                    {
                      term: "Cleaning fee",
                      amount: CLEANING_FEE,
                      note: "Charged only if the unit is left dirty.",
                    },
                  ].map((fee) => (
                    <div
                      key={fee.term}
                      className="grid grid-cols-[1fr_auto] gap-x-4 border-b border-edge-warm py-3"
                    >
                      <dt className="font-medium text-brand-dark">
                        {fee.term}
                      </dt>
                      <dd className="row-span-2 text-lg tabular-nums text-ink">
                        {formatCurrency(fee.amount)}
                      </dd>
                      <dd className="text-sm text-ink-muted">{fee.note}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>
          </section>
        </div>

        <section
          aria-labelledby="steps-heading"
          className="reveal mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:gap-16 lg:px-8 lg:py-20"
        >
          <div className="lg:col-span-5">
            <StayImage
              src={poolPhoto}
              alt="The pool beside the residential building, with the clubhouse and loungers"
              ratio="tall"
              className="rounded-image"
            />
            <h2 className="mt-6 text-2xl text-brand-dark">Pool access</h2>
            <p className="mt-2 text-ink-muted">
              Every stay includes use of the building pool, 6:00 AM to 10:00 PM.
            </p>
            <dl className="mt-4 divide-y divide-edge-warm border-y border-edge-warm">
              {[
                { term: "Pool pass", text: "Good for one day only." },
                {
                  term: "Swimwear",
                  text: "Bring non-cotton clothes for swimming.",
                },
                { term: "Food", text: "No eating at the pool area." },
              ].map((rule) => (
                <div
                  key={rule.term}
                  className="flex flex-wrap justify-between gap-x-4 py-3"
                >
                  <dt className="font-medium text-brand-dark">{rule.term}</dt>
                  <dd className="text-ink-muted">{rule.text}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="lg:col-span-7 lg:pt-8">
            <h2
              id="steps-heading"
              className="text-3xl text-brand-dark sm:text-4xl"
            >
              How to book
            </h2>
            <ol className="mt-8 border-t-2 border-edge-warm">
              {[
                {
                  title: "Choose your dates",
                  text: `Select an available unit and dates at least ${minimumAdvanceDays} ${minimumAdvanceDays === 1 ? "day" : "days"} in advance.`,
                },
                {
                  title: "Review and send",
                  text: "Review the price breakdown, accept the Terms of Service and Privacy Policy, and send your request.",
                },
                {
                  title: "Pay the down payment",
                  text: `Pay the ${formatCurrency(depositAmount)} down payment by GCash QR or bank transfer and send the reference number. Your dates are held once we verify it.`,
                },
              ].map((step, index) => (
                <li
                  key={step.title}
                  className="grid grid-cols-[3.5rem_1fr] gap-x-4 border-b border-edge-warm py-6"
                >
                  <span
                    aria-hidden="true"
                    className="font-heading text-5xl tabular-nums text-action"
                  >
                    {index + 1}
                  </span>
                  <div>
                    <h3 className="text-2xl text-brand-dark">{step.title}</h3>
                    <p className="mt-2 max-w-md text-ink-muted">{step.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {units && units.length > 0 && (
          <section aria-labelledby="cta-heading" className="bg-band">
            <div className="reveal mx-auto flex max-w-7xl flex-col gap-6 px-4 py-14 sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
              <div>
                <h2
                  id="cta-heading"
                  className="text-3xl text-on-band sm:text-4xl"
                >
                  Ready to choose your dates?
                </h2>
                <p className="mt-2 max-w-lg text-on-band/80">
                  Check availability and send a request. Sending a request is
                  free.
                </p>
              </div>
              <ul className="flex flex-wrap gap-3">
                {units.map((unit) => (
                  <li key={unit.id}>
                    <Link
                      to={`/units/${unit.id}`}
                      className={`${linkBase} bg-mango text-on-mango not-disabled:hover:bg-on-band focus-visible:ring-2 focus-visible:ring-white`}
                    >
                      Check {shortUnitName(unit.name)}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}
      </div>
    </>
  );
}

/** Start and end hour on a midnight-to-midnight day, drawn as bars. */
const DAY_CLOCK: {
  label: string;
  hours: string;
  bars: [start: number, end: number][];
}[] = [
  { label: "Day tour", hours: STAY_HOURS.day_tour, bars: [[8, 17]] },
  {
    label: "Overnight",
    hours: `${CHECK_IN_TIME} to ${CHECK_OUT_TIME} the next day`,
    bars: [
      [0, 12],
      [14, 24],
    ],
  },
  { label: "Pool", hours: "6:00 AM to 10:00 PM", bars: [[6, 22]] },
];

function DayClock() {
  return (
    <dl className="mt-8 space-y-4">
      {DAY_CLOCK.map((row) => (
        <div
          key={row.label}
          className="grid items-center gap-x-6 gap-y-1 sm:grid-cols-[16rem_1fr]"
        >
          <div>
            <dt className="font-heading text-xl text-brand-dark">
              {row.label}
            </dt>
            <dd className="text-sm tabular-nums text-ink-muted">{row.hours}</dd>
          </div>
          <dd aria-hidden="true" className="relative h-3 bg-surface">
            {row.bars.map(([start, end]) => (
              <span
                key={start}
                className="absolute inset-y-0 bg-brand"
                style={{
                  left: `${(start / 24) * 100}%`,
                  width: `${((end - start) / 24) * 100}%`,
                }}
              />
            ))}
          </dd>
        </div>
      ))}
      <div aria-hidden="true" className="grid gap-x-6 sm:grid-cols-[16rem_1fr]">
        <span />
        <p className="flex justify-between text-xs text-ink-muted">
          <span>12 AM</span>
          <span>6 AM</span>
          <span>12 noon</span>
          <span>6 PM</span>
          <span>12 AM</span>
        </p>
      </div>
    </dl>
  );
}

function firstSentence(text: string): string {
  return text.trim().split(/(?<=[.!?])\s/)[0] ?? text;
}

/** "Building F - Unit 122" becomes "Unit 122"; other names show in full. */
function shortUnitName(name: string): string {
  return name.match(/Unit\s+\S+/)?.[0] ?? displayUnitName(name);
}
