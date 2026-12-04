import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { nextStay } from "@/lib/booking";
import { todayManila } from "@/lib/dates";
import { getActiveUnits, getReservationsByGuest } from "@/lib/db";
import { formatStayDate } from "@/lib/format";

/** The signed-in guest's current booking, under the header. */
export function NextStayLabel({ guestId }: { guestId: string }) {
  const { pathname } = useLocation();
  const [text, setText] = useState("");

  useEffect(() => {
    let mounted = true;
    Promise.all([getReservationsByGuest(guestId), getActiveUnits()])
      .then(([rows, units]) => {
        const row = nextStay(rows, todayManila());
        if (!mounted) return;
        if (!row) {
          setText("");
          return;
        }
        const room =
          units.find((unit) => unit.id === row.unit_id)?.name ?? "Your stay";
        const status =
          row.status === "confirmed"
            ? "Confirmed"
            : row.paid_at
              ? "Paid, waiting for GilMars"
              : row.payment_reference
                ? "Checking your payment"
                : "Waiting for down payment";
        setText(`${room} · ${formatStayDate(row.check_in)} · ${status}`);
      })
      // A nicety: without it the header simply has no label.
      .catch(() => undefined);
    return () => {
      mounted = false;
    };
  }, [guestId, pathname]);

  if (!text) return null;
  return (
    <p className="border-t border-rule bg-brand-light px-4 py-1.5 text-center text-sm text-brand-dark">
      <Link to="/my-bookings" className="underline">
        Your booking: {text}
      </Link>
    </p>
  );
}
