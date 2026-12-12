import { UnitReviews } from "@/components/public/UnitReviews";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { getBookingRules, getUnitById } from "../lib/db";
import { displayUnitName, formatCurrency } from "../lib/format";
import {
  dayTourRate,
  hasGuestTiers,
  nightlyRate,
  offersDayTour,
} from "../lib/pricing";
import { Button } from "../components/ui/Button";
import { buttonClass } from "../components/ui/buttonStyles";
import { EmptyState } from "../components/ui/EmptyState";
import { Modal } from "../components/ui/Modal";
import { PageHeader } from "../components/ui/PageHeader";
import { Skeleton } from "../components/ui/Skeleton";
import { BookingPanel } from "../components/public/BookingPanel";
import { useBooking } from "../components/public/useBooking";
import { StayImage } from "../components/public/StayImage";
import type { BookingRule, Unit } from "../lib/types";
import { useAuth } from "@/features/auth/useAuth";
import { useToast } from "@/components/ui/useToast";
import { Check, ChevronLeft, ChevronRight } from "lucide-react";
import { Head } from "@/components/ui/Head";
import { unitJsonLd } from "@/lib/seo";
import { SITE_URL } from "@/lib/siteUrl";

const AMENITY_PREVIEW = 8;

export default function UnitDetails() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const isStaff = user?.role === "admin" || user?.role === "super_admin";
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const [unit, setUnit] = useState<Unit | null>(null);
  const [rules, setRules] = useState<BookingRule | null>(null);
  const [loadedRequest, setLoadedRequest] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [galleryIndex, setGalleryIndex] = useState(0);
  const [showAllAmenities, setShowAllAmenities] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  // The mobile bar steps aside while the booking box itself is on screen.
  const [panelInView, setPanelInView] = useState(false);
  const trackRef = useRef<HTMLDivElement>(null);
  const requestKey = `${id ?? ""}:${retry}`;
  const loading = Boolean(id) && loadedRequest !== requestKey;

  useEffect(() => {
    if (!id) return;
    let mounted = true;
    const key = `${id}:${retry}`;
    Promise.all([getUnitById(id), getBookingRules()])
      .then(([unitRow, bookingRules]) => {
        if (!mounted) return;
        setUnit(unitRow);
        setRules(bookingRules);
        setError(null);
      })
      .catch(() => {
        if (!mounted) return;
        setUnit(null);
        setError("We were unable to load this unit. Please try again.");
      })
      .finally(() => {
        if (mounted) setLoadedRequest(key);
      });
    return () => {
      mounted = false;
    };
  }, [id, retry]);

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- reset gallery when the unit changes
    setGalleryIndex(0);
    setLightboxOpen(false);
  }, [id]);

  useEffect(() => {
    const panel = document.getElementById("booking-panel");
    if (!panel || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) =>
      setPanelInView(Boolean(entry?.isIntersecting)),
    );
    observer.observe(panel);
    return () => observer.disconnect();
  }, [unit]);

  const booking = useBooking(unit, searchParams);
  const { available, priceEstimate, stayLength, requestHref } = booking;
  const images = useMemo(() => unit?.image_urls.filter(Boolean) ?? [], [unit]);
  const rateRows = unit
    ? hasGuestTiers(unit)
      ? [
          { label: "1–2 guests", guests: 2 },
          ...(unit.price_3_guests != null && unit.capacity >= 3
            ? [{ label: "3 guests", guests: 3 }]
            : []),
          ...(unit.price_4_guests != null && unit.capacity >= 4
            ? [{ label: "4 guests", guests: 4 }]
            : []),
        ]
      : [{ label: "Any group", guests: 1 }]
    : [];
  const extraGuestNote =
    unit?.extra_guest_fee != null
      ? `+${formatCurrency(unit.extra_guest_fee)} per extra guest beyond 4.`
      : null;

  const canShare =
    typeof navigator !== "undefined" &&
    Boolean(navigator.share || navigator.clipboard);
  async function handleShare() {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: unit?.name, url });
      } else {
        await navigator.clipboard.writeText(url);
        showToast("Link copied.", "success");
      }
    } catch (err) {
      // A dismissed share sheet is not an error.
      if (!(err instanceof DOMException && err.name === "AbortError"))
        showToast("We were unable to share this link.", "error");
    }
  }

  const scrollToPhoto = (index: number) => {
    const track = trackRef.current;
    setGalleryIndex(index);
    track?.scrollTo({ left: index * track.clientWidth, behavior: "smooth" });
  };
  const moveGallery = (direction: number) => {
    if (!images.length) return;
    scrollToPhoto((galleryIndex + direction + images.length) % images.length);
  };
  const retryLoad = () => {
    setError(null);
    setRetry((value) => value + 1);
  };

  if (loading)
    return (
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-10 sm:px-6 lg:px-8">
        <Skeleton className="h-6 w-40" />
        <div className="grid gap-8 lg:grid-cols-[1.3fr_0.7fr]">
          <Skeleton className="aspect-hero w-full rounded-card" />
          <div className="space-y-4">
            <Skeleton className="h-9 w-3/4" />
            <Skeleton className="h-5 w-1/2" />
            <Skeleton className="h-64 w-full rounded-card" />
          </div>
        </div>
      </div>
    );

  if (!id || error || !unit)
    return (
      <div className="px-4 py-16">
        <EmptyState
          headingLevel={1}
          title={error ? "This unit did not load" : "Unit not found"}
          description={
            error ?? "The unit you are looking for may no longer be available."
          }
          action={
            error ? (
              <Button variant="outline" onClick={retryLoad}>
                Try again
              </Button>
            ) : (
              <Link className={buttonClass("outline")} to="/units">
                Our units
              </Link>
            )
          }
        />
      </div>
    );

  const image = images[galleryIndex];
  return (
    <div className="min-h-[70vh] bg-paper px-4 py-7 pb-24 sm:px-6 sm:py-10 lg:px-8 lg:pb-10">
      <Head
        title={unit.name}
        description={
          unit.description ??
          `Book ${unit.name} directly with GilMars. Sleeps ${unit.capacity}, from ${formatCurrency(unit.price_per_night)} per night.`
        }
        image={images[0]}
        jsonLd={unitJsonLd(SITE_URL, unit)}
      />
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex items-start justify-between gap-3">
          <PageHeader
            title={displayUnitName(unit.name)}
            breadcrumbs={[
              { label: "Home", href: "/" },
              { label: "Our units", href: "/units" },
              { label: displayUnitName(unit.name) },
            ]}
          />
          {canShare && (
            <Button variant="outline" onClick={handleShare}>
              Share
            </Button>
          )}
        </div>
        <div className="grid items-start gap-7 lg:grid-cols-[minmax(0,1.25fr)_minmax(20rem,0.75fr)] lg:grid-rows-[auto_1fr] lg:gap-x-12 lg:gap-y-10">
          <div className="min-w-0 space-y-10">
            <section
              aria-label={`${unit.name} photo gallery`}
              className="relative overflow-hidden rounded-image bg-brand-light shadow-raised"
            >
              <div
                key={unit.id}
                ref={trackRef}
                role="region"
                tabIndex={0}
                aria-label="Photos. Scroll or use arrow keys to see more."
                onScroll={(event) => {
                  const track = event.currentTarget;
                  const index = Math.round(
                    track.scrollLeft / track.clientWidth,
                  );
                  if (index !== galleryIndex) setGalleryIndex(index);
                }}
                className="flex snap-x snap-mandatory overflow-x-auto scroll-smooth [scrollbar-width:none] motion-reduce:scroll-auto [&::-webkit-scrollbar]:hidden"
              >
                {images.length ? (
                  images.map((photo, index) => (
                    <button
                      key={`${photo}-${index}`}
                      type="button"
                      className="aspect-hero w-full shrink-0 snap-center cursor-zoom-in sm:aspect-gallery"
                      aria-label={`Open photo ${index + 1} of ${images.length} in full screen`}
                      onClick={() => setLightboxOpen(true)}
                    >
                      <StayImage
                        src={photo}
                        alt={`${unit.name}, photo ${index + 1} of ${images.length}`}
                        priority={index === 0}
                        className="size-full"
                      />
                    </button>
                  ))
                ) : (
                  <div className="aspect-hero w-full shrink-0 sm:aspect-gallery">
                    <StayImage alt={unit.name} className="size-full" />
                  </div>
                )}
              </div>
              {images.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Previous photo"
                    onClick={() => moveGallery(-1)}
                    className="absolute left-3 top-1/2 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-surface/95 text-brand shadow-raised transition-[background-color,transform] duration-ui ease-ui hover:scale-105 hover:bg-surface active:scale-95 motion-reduce:transform-none"
                  >
                    <ChevronLeft className="size-5" strokeWidth={1.5} />
                  </button>
                  <button
                    type="button"
                    aria-label="Next photo"
                    onClick={() => moveGallery(1)}
                    className="absolute right-3 top-1/2 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-surface/95 text-brand shadow-raised transition-[background-color,transform] duration-ui ease-ui hover:scale-105 hover:bg-surface active:scale-95 motion-reduce:transform-none"
                  >
                    <ChevronRight className="size-5" strokeWidth={1.5} />
                  </button>
                  <span
                    aria-live="polite"
                    className="absolute bottom-3 right-3 rounded-full bg-brand-dark/85 px-3 py-1.5 text-xs font-medium text-on-fill"
                  >
                    {galleryIndex + 1} / {images.length}
                  </span>
                </>
              )}
            </section>
            <section className="reveal border-t border-rule-strong pt-6">
              <h2 className="font-heading text-3xl text-brand-dark sm:text-4xl">
                About this unit
              </h2>
              {unit.description && (
                <p className="mt-3 whitespace-pre-line leading-7 text-ink-muted">
                  {unit.description}
                </p>
              )}
              <p className="mt-6 text-sm text-ink-muted">
                Sleeps up to {unit.capacity}{" "}
                {unit.capacity === 1 ? "guest" : "guests"}.
              </p>
              <div className="mt-3 overflow-x-auto rounded-card border border-rule bg-surface">
                <table className="w-full text-left tabular-nums">
                  <caption className="sr-only">
                    Rates by number of guests
                  </caption>
                  <thead className="text-sm text-ink-muted">
                    <tr>
                      <th scope="col" className="p-3 font-medium">
                        Guests
                      </th>
                      <th scope="col" className="p-3 font-medium">
                        Per night
                      </th>
                      {offersDayTour(unit) && (
                        <th scope="col" className="p-3 font-medium">
                          Day tour
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-rule">
                    {rateRows.map((row) => (
                      <tr key={row.label}>
                        <th scope="row" className="p-3 font-medium text-ink">
                          {row.label}
                        </th>
                        <td className="p-3 font-heading text-lg text-brand-dark">
                          {formatCurrency(nightlyRate(unit, row.guests))}
                        </td>
                        {offersDayTour(unit) && (
                          <td className="p-3 font-heading text-lg text-brand-dark">
                            {formatCurrency(dayTourRate(unit, row.guests))}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {extraGuestNote && (
                <p className="mt-2 text-sm text-ink-muted">{extraGuestNote}</p>
              )}
              {offersDayTour(unit) && (
                <p className="mt-1 text-sm text-ink-muted">
                  A day tour is a single-day visit with no overnight stay.
                </p>
              )}
            </section>
          </div>

          <BookingPanel
            unit={unit}
            rules={rules}
            booking={booking}
            isStaff={isStaff}
            className="lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:[@media(min-height:64rem)]:sticky lg:[@media(min-height:64rem)]:top-24"
          />

          <div className="min-w-0 space-y-10">
            <section className="reveal border-t border-rule-strong pt-6">
              <h2 className="font-heading text-3xl text-brand-dark sm:text-4xl">
                What this unit offers
              </h2>
              {unit.amenities.length ? (
                <>
                  <ul className="mt-4 grid gap-x-8 gap-y-2.5 text-ink sm:grid-cols-2">
                    {unit.amenities.slice(0, AMENITY_PREVIEW).map((amenity) => (
                      <li key={amenity} className="flex items-start gap-2.5">
                        <Check
                          className="mt-0.5 size-5 shrink-0 text-brand"
                          strokeWidth={1.5}
                        />
                        {amenity}
                      </li>
                    ))}
                  </ul>
                  {unit.amenities.length > AMENITY_PREVIEW && (
                    <Button
                      variant="outline"
                      className="mt-4"
                      aria-haspopup="dialog"
                      onClick={() => setShowAllAmenities(true)}
                    >
                      {`Show all ${unit.amenities.length} amenities`}
                    </Button>
                  )}
                  <Modal
                    open={showAllAmenities}
                    onClose={() => setShowAllAmenities(false)}
                    title="What this unit offers"
                  >
                    <ul className="grid gap-2.5 text-ink">
                      {unit.amenities.map((amenity) => (
                        <li key={amenity} className="flex items-start gap-2.5">
                          <Check
                            className="mt-0.5 size-5 shrink-0 text-brand"
                            strokeWidth={1.5}
                          />
                          {amenity}
                        </li>
                      ))}
                    </ul>
                  </Modal>
                </>
              ) : (
                <p className="mt-3 text-sm text-ink-muted">
                  No amenities are listed.
                </p>
              )}
            </section>
            <UnitReviews unitId={unit.id} />
            <section className="reveal">
              <h2 className="font-heading text-3xl text-brand-dark sm:text-4xl">
                House rules
              </h2>
              <p className="mt-3 text-sm text-ink-muted">
                Read the{" "}
                <Link className="text-brand underline" to="/house-rules">
                  house rules
                </Link>{" "}
                before booking.
              </p>
            </section>
          </div>
        </div>
        <div
          inert={panelInView}
          className={`fixed inset-x-0 bottom-0 z-sticky border-t border-rule bg-surface p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-raised transition-transform duration-ui ease-ui lg:hidden ${panelInView ? "translate-y-full" : ""}`}
        >
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
            {available && !isStaff ? (
              <>
                <p className="min-w-0 font-heading text-xl tabular-nums text-brand-dark">
                  {formatCurrency(priceEstimate)}
                  <span className="block font-sans text-sm text-ink-muted">
                    {stayLength}, available
                  </span>
                </p>
                <Link to={requestHref} className={buttonClass("primary")}>
                  Request these dates
                </Link>
              </>
            ) : (
              <>
                <p className="min-w-0 whitespace-nowrap font-heading text-xl tabular-nums text-brand-dark">
                  {formatCurrency(unit.price_per_night)}
                  <span className="font-sans text-sm text-ink-muted">
                    {" "}
                    / night
                  </span>
                </p>
                <Button
                  type="button"
                  onClick={() =>
                    document
                      .getElementById("booking-panel")
                      ?.scrollIntoView({ behavior: "auto", block: "start" })
                  }
                >
                  Check dates
                </Button>
              </>
            )}
          </div>
        </div>
        <Modal
          open={lightboxOpen}
          onClose={() => setLightboxOpen(false)}
          title={`${unit.name} photo ${galleryIndex + 1} of ${images.length}`}
        >
          <div className="space-y-3">
            {image && (
              <StayImage
                src={image}
                alt={`${unit.name}, photo ${galleryIndex + 1}`}
                fit="contain"
                className="aspect-hero max-h-[65vh] w-full rounded-control"
              />
            )}
            {images.length > 1 && (
              <div className="flex justify-between gap-2">
                <Button variant="outline" onClick={() => moveGallery(-1)}>
                  Previous photo
                </Button>
                <Button variant="outline" onClick={() => moveGallery(1)}>
                  Next photo
                </Button>
              </div>
            )}
          </div>
        </Modal>
      </div>
    </div>
  );
}
