import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { buttonClass } from "@/components/ui/buttonStyles";
import { Card } from "@/components/ui/Card";
import { PageHeader } from "@/components/ui/PageHeader";
import { getBookingRules } from "@/lib/db";
import { formatCurrency } from "@/lib/format";
import { useAuth } from "@/features/auth/useAuth";
import {
  CHECK_IN_TIME,
  CHECK_OUT_TIME,
  CLEANING_FEE,
  SECURITY_DEPOSIT,
  CONTACT_EMAIL,
  SOCIAL_NAME,
  DEFAULT_DOWN_PAYMENT,
} from "@/lib/policies";
import { ChevronDown } from "lucide-react";

function questions(minDays: number) {
  const days = `${minDays} ${minDays === 1 ? "day" : "days"}`;
  return [
    {
      title: "Is same-day booking available?",
      answer: `Same-day bookings are not available. Please choose a check-in date at least ${days} ahead; the earliest available date is shown below the calendar.`,
    },
    {
      title: "How is the check-out date counted?",
      answer:
        "Check-out is the day you leave and is not charged as a night. For example, a stay from the 10th to the 12th is 2 nights.",
    },
    {
      title: "How much is the down payment, and how may I pay?",
      showDeposit: true,
      answer:
        "It is non-refundable. You may pay by GCash QR or bank transfer to the accounts shown after you book, then enter the reference number in StaySync. The balance is due on or before check-in.",
    },
    {
      title: "How are rates charged, and do you offer day tours?",
      answer:
        "Yes, we offer both overnight stays and day tours. Overnight rates are charged per night: ₱1,899 for 1–2 guests, ₱2,399 for 3 and ₱2,899 for 4. Day tours run from 8:00 AM to 5:00 PM: ₱1,599 for 1–2 guests, ₱2,099 for 3 and ₱2,599 for 4. Each room’s page shows its current rates. The regular rate applies on holidays and on PH Arena concert dates.",
    },
    {
      title: "What time are check-in and check-out?",
      answer: `Check-in is at ${CHECK_IN_TIME} and check-out is at ${CHECK_OUT_TIME}, regardless of your arrival time. We are unable to offer early check-in or late check-out; any extra hour is charged at ₱300.`,
    },
    {
      title: "What should I bring?",
      answer: `Please bring a valid ID for every guest, as only registered guests may stay, and non-cotton clothes for the pool. A ${formatCurrency(SECURITY_DEPOSIT)} security deposit is collected at check-in and refunded at check-out. A ${formatCurrency(CLEANING_FEE)} cleaning fee applies only if the room is left dirty.`,
    },
    {
      title: "When are my dates held?",
      answer:
        "Your dates are held once GilMars verifies your down payment and your booking shows as Confirmed.",
    },
    {
      title: "How may I cancel a request?",
      answer:
        "While your request is Pending, open My reservations and choose Cancel request. Please note that confirmed bookings cannot be cancelled and the down payment is non-refundable.",
    },
    {
      title: "May I reschedule my stay?",
      answer:
        "Yes. Please request it at least 5 days before your booking date through Inquire now. An additional fee of 30% of the rate applies.",
    },
    {
      title: "How are inquiry categories used?",
      answer:
        "You choose a topic when you send an inquiry, and StaySync also reads your message to help our team route it. Booking request is about requesting a stay, Availability is about open dates, General question covers other information, and Concern is a complaint or problem for our team to review.",
    },
  ];
}

export default function Help() {
  const { user } = useAuth();
  const isStaff = user?.role === "admin" || user?.role === "super_admin";
  const [depositAmount, setDepositAmount] = useState(DEFAULT_DOWN_PAYMENT);
  const [minDays, setMinDays] = useState(1);
  useEffect(() => {
    void getBookingRules()
      .then((rules) => {
        setDepositAmount(rules.deposit_amount);
        setMinDays(Math.max(1, rules.min_advance_days));
      })
      .catch(() => undefined);
  }, []);

  return (
    <div className="mx-auto max-w-4xl space-y-10 px-4 py-8 sm:px-6 sm:py-10">
      <PageHeader title="FAQ" />

      <section aria-labelledby="help-booking-title" className="space-y-2">
        <h2
          id="help-booking-title"
          className="font-heading text-2xl text-brand-dark"
        >
          Frequently asked questions
        </h2>
        {questions(minDays).map((item) => (
          <details
            key={item.title}
            className="group border-b border-rule-strong py-2"
          >
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 rounded-control font-medium text-brand-dark [&::-webkit-details-marker]:hidden">
              {item.title}
              <ChevronDown
                className="size-5 shrink-0 text-brand transition-transform duration-ui group-open:rotate-180 motion-reduce:transition-none"
                strokeWidth={1.5}
              />
            </summary>
            <p className="pt-3 text-sm leading-6 text-ink-muted">
              {"showDeposit" in item
                ? `The current down payment is ${formatCurrency(depositAmount)}. ${item.answer}`
                : item.answer}
            </p>
          </details>
        ))}
      </section>

      <section aria-labelledby="help-inquiries-title" className="space-y-4">
        <h2
          id="help-inquiries-title"
          className="font-heading text-2xl text-brand-dark"
        >
          Inquiries and contact
        </h2>
        <Card className="space-y-3 p-5 sm:p-6">
          <p className="text-sm leading-6 text-ink-muted">
            You may contact the GilMars team through Inquire now. No account is
            required. Sign in if you would like to follow your inquiry under My
            inquiries.
          </p>
          <p className="text-sm leading-6 text-ink-muted">
            Email{" "}
            <a
              className="text-brand underline"
              href={`mailto:${CONTACT_EMAIL}`}
            >
              {CONTACT_EMAIL}
            </a>{" "}
            or message {SOCIAL_NAME} on Facebook and Instagram.
          </p>
          {!isStaff && (
            <div className="flex flex-wrap gap-3 pt-1">
              <Link to="/inquire" className={buttonClass("primary")}>
                Inquire now
              </Link>
              <Link to="/my-inquiries" className={buttonClass("secondary")}>
                My inquiries
              </Link>
            </div>
          )}
        </Card>
      </section>

      <section
        aria-labelledby="help-dates-title"
        className="flex flex-wrap items-center justify-between gap-3"
      >
        <h2
          id="help-dates-title"
          className="font-heading text-2xl text-brand-dark"
        >
          Want to stay?
        </h2>
        <Link to="/units" className={buttonClass("secondary")}>
          Our rooms
        </Link>
      </section>
    </div>
  );
}
