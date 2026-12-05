import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { submitReview } from "@/lib/db";

/** One review per completed stay; the database enforces both rules. */
export function ReviewForm({
  reservationId,
  onSaved,
}: {
  reservationId: string;
  onSaved: () => void;
}) {
  const [rating, setRating] = useState("");
  const [comment, setComment] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!rating || saving) return;
    setSaving(true);
    setError("");
    try {
      await submitReview({ reservationId, rating: Number(rating), comment });
      onSaved();
    } catch {
      setError("We were unable to save your review. Please try again.");
      setSaving(false);
    }
  }

  return (
    <form onSubmit={(event) => void save(event)} className="space-y-3">
      <Select
        id={`rating-${reservationId}`}
        label="Rating"
        required
        value={rating}
        onChange={(event) => setRating(event.target.value)}
      >
        <option value="">Select a rating</option>
        <option value="5">5 stars, excellent</option>
        <option value="4">4 stars, good</option>
        <option value="3">3 stars, fair</option>
        <option value="2">2 stars, poor</option>
        <option value="1">1 star, very poor</option>
      </Select>
      <Textarea
        id={`review-${reservationId}`}
        label="Comment (optional)"
        maxLength={1000}
        value={comment}
        onChange={(event) => setComment(event.target.value)}
      />
      <p className="text-sm text-ink-muted">
        Your review and your first name are shown publicly on the unit page.
      </p>
      {error && (
        <p role="alert" className="text-sm text-danger-700">
          {error}
        </p>
      )}
      <Button type="submit" loading={saving} disabled={!rating}>
        Submit review
      </Button>
    </form>
  );
}
