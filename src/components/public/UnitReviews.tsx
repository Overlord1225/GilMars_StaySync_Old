import { useEffect, useState } from "react";
import { Star } from "lucide-react";
import { getUnitReviews } from "@/lib/db";
import { formatTimestamp } from "@/lib/format";
import type { PublicReview } from "@/lib/types";

/** Reviews on the room page. Renders nothing until the room has one. */
export function UnitReviews({ unitId }: { unitId: string }) {
  const [reviews, setReviews] = useState<PublicReview[]>([]);

  useEffect(() => {
    let mounted = true;
    getUnitReviews(unitId)
      .then((rows) => {
        if (mounted) setReviews(rows);
      })
      .catch(() => undefined);
    return () => {
      mounted = false;
    };
  }, [unitId]);

  if (!reviews.length) return null;
  const average =
    reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length;

  return (
    <section
      aria-labelledby="reviews-heading"
      className="border-t border-rule-strong pt-6"
    >
      <h2
        id="reviews-heading"
        className="font-heading text-3xl text-brand-dark sm:text-4xl"
      >
        Guest reviews
      </h2>
      <p className="mt-2 flex items-center gap-2 tabular-nums text-ink">
        <Star
          aria-hidden="true"
          className="size-5 fill-mango text-mango"
          strokeWidth={1.5}
        />
        {average.toFixed(1)} out of 5 · {reviews.length}{" "}
        {reviews.length === 1 ? "review" : "reviews"}
      </p>
      <ul className="mt-4 divide-y divide-rule">
        {reviews.map((review) => (
          <li
            key={`${review.created_at}-${review.first_name}`}
            className="space-y-1 py-3"
          >
            <p className="font-medium text-brand-dark">
              {review.first_name ?? "Former guest"} · {review.rating} out of 5
            </p>
            <p className="text-sm text-ink-muted">
              {formatTimestamp(review.created_at)}
            </p>
            {review.comment && (
              <p className="whitespace-pre-line text-ink">{review.comment}</p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
