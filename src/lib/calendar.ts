import { addDays } from "./dates";
import type { Reservation } from "./types";

export function sourceLabel(source: Reservation["source"]): string {
  if (source === "block") return "Blocked";
  return source === "staysync" ? "StaySync" : "Airbnb";
}

export type DayInfo = {
  id: string;
  kind: "booked" | "blocked" | "pending";
  short: string;
  full: string;
};

/**
 * Who holds each night of one room, for staff calendars only (it carries names).
 * Half-open: the check-out day gets nothing. A booked night wins over requests.
 */
export function staffDayInfo(
  rows: Reservation[],
  unitId: string,
  nameOf: (row: Reservation) => string,
): Map<string, DayInfo> {
  const info = new Map<string, DayInfo>();
  const pending = new Map<string, Reservation[]>();
  for (const row of rows) {
    if (row.unit_id !== unitId) continue;
    // A completed stay no longer holds its dates, same as in the database.
    if (row.status !== "confirmed" && row.status !== "pending") continue;
    for (let day = row.check_in; day < row.check_out; day = addDays(day, 1)) {
      if (row.status === "pending") {
        pending.set(day, [...(pending.get(day) ?? []), row]);
        continue;
      }
      const name = nameOf(row);
      info.set(
        day,
        row.source === "block"
          ? {
              id: row.id,
              kind: "blocked",
              short: "Blocked",
              full: `Blocked: ${name}`,
            }
          : {
              id: row.id,
              kind: "booked",
              short: name.split(" ")[0] ?? name,
              full: `Booked by ${name}`,
            },
      );
    }
  }
  for (const [day, requests] of pending) {
    const first = requests[0];
    if (!first || info.has(day)) continue;
    const name = nameOf(first);
    const more = requests.length - 1;
    info.set(day, {
      id: first.id,
      kind: "pending",
      short: `${name.split(" ")[0]}${more ? ` +${more}` : ""}`,
      full: `Pending request from ${name}${more ? ` and ${more} more` : ""}`,
    });
  }
  return info;
}
