import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { BookingRule, Unit } from "../lib/types";
import { formatCurrency } from "../lib/format";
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
} from "@/lib/policies";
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

  return (
    <>
      <Head
        title="Home"
        description="Overnight stays and day tours at GilMars, booked directly through StaySync."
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
                Book directly with GilMars. Choose your dates and pay the down
                payment, and our team will confirm your reservation.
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
              </div>
            </div>
            {units?.length === 0 && (
              <p className="mt-8 text-ink-muted">
                The rooms did not load here.{" "}
                <Link to="/units" className="font-medium text-brand underline">
                  See our rooms
                </Link>
                .
              </p>
            )}
            {units === null ? (
              <Skeleton
                className="mt-8 aspect-card w-full max-w-2xl rounded-card"
                label="Loading rooms"
              />
            ) : (
              <ul className="mt-8 grid gap-8 md:grid-cols-2">
                {units.map((unit) => (
                  <UnitCard
                    key={unit.id}
                    unit={unit}
                    to={`/units/${unit.id}`}
                    compact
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
                How to book
              </h2>
              <ol className="mt-10 grid gap-8 md:grid-cols-3 md:gap-10">
                {[
                  {
                    title: "Choose your dates",
                    text: `Select an available room and dates at least ${minimumAdvanceDays} ${minimumAdvanceDays === 1 ? "day" : "days"} in advance.`,
                  },
                  {
                    title: "Review and accept",
                    text: "Review the price breakdown and accept the Terms of Service and Privacy Policy.",
                  },
                  {
                    title: "Pay the down payment",
                    text: "Pay by GCash QR or bank transfer and submit the reference number. We confirm your reservation once the payment is verified.",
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
                  6:00 AM to 10:00 PM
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
                Rates, schedules and fees.
              </p>
              <Link
                to="/help"
                className="mt-2 inline-flex min-h-11 items-center font-medium text-brand underline"
              >
                Read the FAQ
              </Link>
            </div>
            <div className="space-y-10 md:col-span-8">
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
                        <th key={column.name} scope="col" className="py-3 pr-2">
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
                      <tr key={row.label} className="border-b border-edge-warm">
                        <th
                          scope="row"
                          className="py-3 pr-2 font-normal text-ink-muted"
                        >
                          {row.label}
                        </th>
                        <td className="py-3 pr-2 text-lg text-ink">
                          {row.overnight}
                        </td>
                        <td className="py-3 text-lg text-ink">{row.dayTour}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ))}
              <div>
                <h3 className="text-2xl text-brand-dark">Fees</h3>
                <dl className="mt-3 border-t-2 border-edge-warm">
                  {[
                    {
                      term: "Down payment",
                      amount: depositAmount,
                      note: "Non-refundable. Required to confirm a reservation.",
                    },
                    {
                      term: "Security deposit",
                      amount: SECURITY_DEPOSIT,
                      note: "Collected at check-in and refunded at check-out.",
                    },
                    {
                      term: "Cleaning fee",
                      amount: CLEANING_FEE,
                      note: "Charged only if the room is left dirty.",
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
      </div>
    </>
  );
}
