/**
 * Splits the admin's comma-separated amenity list. Commas inside parentheses
 * belong to the item, so "TV (YouTube, Netflix)" stays whole.
 */
export function splitAmenities(text: string): string[] {
  return text
    .split(/,(?![^()]*\))/)
    .map((item) => item.trim())
    .filter(Boolean);
}
