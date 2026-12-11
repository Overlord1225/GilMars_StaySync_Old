import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Card } from "@/components/ui/Card";
import { Head } from "@/components/ui/Head";
import { Modal } from "@/components/ui/Modal";
import { PageHeader } from "@/components/ui/PageHeader";
import { useAuth } from "@/features/auth/useAuth";
import { getBookingRules } from "@/lib/db";
import { formatCurrency } from "@/lib/format";
import {
  CLEANING_FEE,
  CONTACT_EMAIL,
  SECURITY_DEPOSIT,
  DEFAULT_DOWN_PAYMENT,
  BUSINESS_NAME,
  BUSINESS_ADDRESS,
  FACEBOOK_URL,
  POLICY_VERSION,
  SOCIAL_NAME,
} from "@/lib/policies";

type Section = { title: string; body: ReactNode };
export type Doc = "terms" | "privacy" | "cancellation" | "house-rules";

function useDeposit() {
  const [amount, setAmount] = useState(DEFAULT_DOWN_PAYMENT);
  useEffect(() => {
    void getBookingRules()
      .then((rules) => setAmount(rules.deposit_amount))
      .catch(() => undefined);
  }, []);
  return formatCurrency(amount);
}

function list(items: string[]) {
  return (
    <ul className="list-disc space-y-1 pl-5">
      {items.map((i) => (
        <li key={i}>{i}</li>
      ))}
    </ul>
  );
}

const facebook = (
  <a
    className="text-brand underline"
    href={FACEBOOK_URL}
    target="_blank"
    rel="noreferrer"
  >
    {SOCIAL_NAME} on Facebook
  </a>
);

// POLICY_VERSION is a plain YYYY-MM-DD date.
const effectiveDate = new Intl.DateTimeFormat("en-PH", {
  dateStyle: "long",
  timeZone: "UTC",
}).format(new Date(`${POLICY_VERSION}T00:00:00Z`));

const mail = (
  <a className="text-brand underline" href={`mailto:${CONTACT_EMAIL}`}>
    {CONTACT_EMAIL}
  </a>
);

function content(
  doc: Doc,
  deposit: string,
  isStaff: boolean,
): { title: string; sections: Section[] } {
  switch (doc) {
    case "terms":
      return {
        title: "Terms of Service",
        sections: [
          {
            title: "Acceptance of these Terms",
            body: list([
              "These Terms govern the use of StaySync, the online reservation and inquiry system of GilMars.",
              "By submitting a Reservation request, the Guest accepts these Terms, the Cancellation Policy, the House Rules and the Privacy Policy.",
              "Electronic acceptance is recorded with the date, time and version, and is recognised under the Electronic Commerce Act of 2000 (Republic Act No. 8792).",
            ]),
          },
          {
            title: "Definitions",
            body: list([
              `“GilMars” means ${BUSINESS_NAME}, ${BUSINESS_ADDRESS}, the owner and operator of the listed units.`,
              "“Guest” means a person who inquires about or reserves a unit.",
              "“Reservation” means a request or booking for an overnight stay or day tour.",
              "“Down Payment” means the fixed amount required to confirm a direct Reservation.",
            ]),
          },
          {
            title: "Eligibility and accounts",
            body: list([
              "The person making a Reservation must be at least 18 years old and is responsible for every member of the party.",
              "Guests under 18 may stay only with the consent of a parent or legal guardian. GilMars staff may ask for proof of consent at check-in.",
              "The Guest shall provide accurate information and keep sign-in details confidential.",
              "GilMars may deactivate an account that is used for fraud, abuse or breach of these Terms. The reason is shown at sign-in.",
            ]),
          },
          {
            title: "Rates and prices",
            body: list([
              "All rates are in Philippine pesos (₱) and are shown on each unit page before booking.",
              "The total depends on the stay type, number of guests and number of nights, and is shown on the review step before the request is submitted.",
              `A security deposit of ${formatCurrency(SECURITY_DEPOSIT)} is collected at check-in and refunded at check-out. A cleaning fee of ${formatCurrency(CLEANING_FEE)} applies only if the unit is left dirty.`,
              "Charges for loss, damage and extra items are listed in the House Rules.",
            ]),
          },
          {
            title: "Booking and confirmation",
            body: list([
              "A Pending request does not hold any date. Only a Confirmed Reservation blocks dates.",
              "Same-day Reservations are not accepted. The advance notice period is shown in the calendar.",
              "The check-out day is not counted as a night, so consecutive stays are permitted.",
              "A request with no payment reference expires after the period shown on the booking page.",
              "GilMars may decline a request. Any payment received for a declined request is returned.",
            ]),
          },
          {
            title: "Payment",
            body: list([
              `A Down Payment of ${deposit} must be paid and verified before a direct Reservation is confirmed. It is non-refundable if the Guest cancels or does not arrive.`,
              "StaySync does not process payments. The Guest pays by GCash or bank transfer to the accounts shown and submits the reference number.",
              "A payment received after the dates are taken or after the request has closed is returned to the Guest.",
              "The balance is due on or before check-in, when the Guest signs the contract with GilMars staff at the clubhouse.",
              "Pay only to the accounts shown in StaySync. Do not send passwords, one-time PINs or card details to anyone.",
            ]),
          },
          {
            title: "Cancellation, rescheduling and refunds",
            body: (
              <ul className="list-disc space-y-1 pl-5">
                <li>
                  The Guest’s rights to cancel or reschedule are set out in the{" "}
                  <Link
                    className="text-brand underline"
                    to="/cancellation-policy"
                  >
                    Cancellation Policy
                  </Link>
                  .
                </li>
                <li>
                  If GilMars cancels a Confirmed Reservation, the Guest may
                  choose a full refund of all amounts paid, including the Down
                  Payment, or move to new available dates.
                </li>
              </ul>
            ),
          },
          {
            title: "Guest responsibilities",
            body: (
              <ul className="list-disc space-y-1 pl-5">
                <li>Present a valid ID at check-in.</li>
                <li>Allow only registered guests in the unit.</li>
                <li>
                  Follow the{" "}
                  <Link className="text-brand underline" to="/house-rules">
                    House Rules
                  </Link>{" "}
                  and the rules of the building and pool.
                </li>
                <li>Pay for loss or damage caused by the party.</li>
              </ul>
            ),
          },
          {
            title: "Liability and events beyond control",
            body: list([
              "GilMars takes reasonable care to keep rates and availability accurate but does not guarantee that StaySync is free of error or always available.",
              "GilMars is not liable for delay or failure caused by events beyond its reasonable control, such as typhoons, floods, earthquakes, power or water interruptions or government orders. If such an event prevents a Confirmed Reservation, GilMars will offer new dates or a refund.",
              "Nothing in these Terms limits rights or liabilities that cannot be limited under Philippine law, including the Consumer Act of the Philippines (Republic Act No. 7394) and the Internet Transactions Act of 2023 (Republic Act No. 11967).",
            ]),
          },
          {
            title: "Complaints and disputes",
            body: (
              <ul className="list-disc space-y-1 pl-5">
                <li>
                  Send a complaint through Inquire now with the topic Concern,
                  by email to {mail}, or through {facebook}.
                </li>
                <li>
                  GilMars aims to resolve complaints within 7 calendar days.
                </li>
                <li>
                  If a complaint remains unresolved after 7 calendar days, the
                  Guest may bring it to the Department of Trade and Industry,
                  another competent agency or the courts.
                </li>
                <li>
                  These Terms are governed by the laws of the Philippines.
                </li>
              </ul>
            ),
          },
          {
            title: "Changes",
            body: list([
              "GilMars may amend these Terms. A change applies only to Reservations submitted after it takes effect.",
              "If a provision is found invalid, the remaining provisions stay in effect.",
            ]),
          },
        ],
      };
    case "privacy":
      return {
        title: "Privacy Policy",
        sections: [
          {
            title: "Who is responsible",
            body: (
              <p>
                {BUSINESS_NAME} (“GilMars”), {BUSINESS_ADDRESS}, is the personal
                information controller for data collected through StaySync under
                the Data Privacy Act of 2012 (Republic Act No. 10173). The owner
                of GilMars serves as Data Protection Officer and receives
                privacy requests at {mail}.
              </p>
            ),
          },
          {
            title: "Information collected",
            body: list([
              "Account data: name and email address, or the Google account name and email address when signing in with Google.",
              "Reservation data: dates, unit, number of guests, notes, accepted terms version, payment method, amount and reference number.",
              "Review data: rating, comment and first name. Reviews are public on the unit page.",
              "Inquiry data: messages, preferred dates and the assigned category. For inquiries sent without an account, also the name and email address provided.",
              "Staff notes: notes that GilMars staff write on a Reservation. Guests do not see these notes.",
              "Activity records: staff actions on accounts and Reservations.",
              "Device storage: your browser keeps your sign-in session and display settings. StaySync does not use advertising cookies.",
            ]),
          },
          {
            title: "Purposes and lawful basis",
            body: list([
              "To create accounts, process Reservations and answer inquiries, as needed to perform a contract or a request made by you.",
              "To verify payments and keep the records that the law requires.",
              "To prevent double booking, fraud and misuse, and to keep the system secure, as a legitimate interest of GilMars.",
              "GilMars does not use your data for advertising and does not sell it.",
            ]),
          },
          {
            title: "Sharing and transfer",
            body: list([
              "GilMars staff and the owner see account, Reservation and inquiry data.",
              "Supabase (database and sign-in), Vercel (website hosting), and Google (sign-in with Google, web fonts and confirmation emails sent through Gmail) process data as service providers. Their servers may be outside the Philippines.",
              "Data is disclosed to other parties only with your consent or when the law requires it.",
            ]),
          },
          {
            title: "Retention",
            body: list([
              "Personal details of a Guest are cleared 30 days after the last check-out. A record of the stay (dates, unit and booking source) and the sign-in email address are kept.",
              "The name and comment on a review are removed on the same schedule; the rating is kept.",
              "A name and email address sent with an inquiry without an account are kept until you ask for their removal.",
            ]),
          },
          {
            title: "Security",
            body: list([
              "Data is sent over an encrypted connection.",
              "Access is limited by account role, and staff actions are logged.",
              "If a personal data breach that is likely to cause serious harm occurs, GilMars will notify the National Privacy Commission and the affected persons within 72 hours of knowing of it, as the rules require.",
            ]),
          },
          {
            title: "Your rights",
            body: list([
              "To be informed of how your data is processed.",
              "To access your data and obtain a copy in a usable format.",
              "To correct inaccurate or outdated data.",
              "To object to processing or withdraw consent.",
              "To request erasure or blocking of your data.",
              "To claim damages for unlawful or inaccurate processing.",
              "To file a complaint with the National Privacy Commission (privacy.gov.ph).",
              "Your lawful heirs or authorised representative may exercise these rights where the law allows.",
            ]),
          },
          {
            title: "Using your rights",
            body: (
              <ul className="list-disc space-y-1 pl-5">
                <li>Edit your name under Account.</li>
                <li>Request account deletion under Account.</li>
                <li>
                  For any other request, send an email to {mail}
                  {!isStaff && (
                    <>
                      {" "}
                      or a message through{" "}
                      <Link className="text-brand underline" to="/inquire">
                        Inquire now
                      </Link>
                    </>
                  )}
                  .
                </li>
              </ul>
            ),
          },
          {
            title: "Children and changes",
            body: list([
              "Accounts and Reservations are for persons 18 years old or older.",
              "Guests under 18 may join a stay only with the consent of a parent or legal guardian.",
              "GilMars may amend this Policy. The current text is always shown on this page.",
            ]),
          },
        ],
      };
    case "cancellation":
      return {
        title: "Cancellation policy",
        sections: [
          {
            title: "Pending requests",
            body: "A Pending request may be cancelled at any time from My reservations by selecting Cancel request. No down payment has been confirmed at that stage.",
          },
          {
            title: "Confirmed stays",
            body: "Confirmed reservations may not be cancelled. The down payment is non-refundable.",
          },
          {
            title: "Rescheduling",
            body: "A request to reschedule must be made at least 5 days before the reserved date and is subject to an additional fee of 30% of the rate. Please send the request through Inquire now.",
          },
        ],
      };
    case "house-rules":
      return {
        title: "House rules",
        sections: [
          {
            title: "In the unit",
            body: list([
              "No pets.",
              "Strictly no smoking or vaping inside the unit.",
              "Alcohol is allowed. Please drink responsibly.",
              "No cooking inside the unit. Take-out food, snacks and drinks are allowed, and utensils are provided.",
              "Be considerate of noise, especially during quiet hours.",
              "Wear slippers inside the unit to keep it clean.",
              "Turn off the air conditioning and TV before leaving.",
              "Keep to the maximum number of guests shown on each unit.",
            ]),
          },
          {
            title: "Clean as you go (CLAYGO)",
            body: list([
              "Tidy up as you go. Wash and put away used dishes, and dispose of trash daily in the garbage room.",
              "A ₱500 cleaning fee applies only if the unit or bathroom is left dirty.",
              "An extra garbage bag is under the sink.",
              "Unit 122 garbage area: left side of the hallway, outside the glass (grey) door. For other units, staff will show you at check-in.",
            ]),
          },
          {
            title: "Charges and deposits",
            body: list([
              "Lost or damaged appliances, home decor, utensils and other items are charged to the guest.",
              "Lost keys are fined ₱1,000.",
              "Extra blanket or towel: ₱100 each.",
              "A ₱500 security deposit is collected at check-in and refunded at check-out.",
            ]),
          },
        ],
      };
  }
}

function Sections({ sections }: { sections: Section[] }) {
  return sections.map((section, index) => (
    <section
      key={section.title}
      className="space-y-2 py-3 first:pt-0 last:pb-0"
    >
      <h2 className="font-heading text-xl text-brand-dark">
        {index + 1}. {section.title}
      </h2>
      <div className="text-sm leading-6 text-ink-muted">{section.body}</div>
    </section>
  ));
}

/** A policy read in place, so the reader never leaves the page they are on. */
export function PolicyDialog({
  doc,
  onClose,
}: {
  doc: Doc | null;
  onClose: () => void;
}) {
  const deposit = useDeposit();
  const policy = doc ? content(doc, deposit, false) : null;
  return (
    <Modal open={doc !== null} onClose={onClose} title={policy?.title}>
      {policy && <Sections sections={policy.sections} />}
    </Modal>
  );
}

const TABS = [
  { doc: "terms", label: "Terms of Service", to: "/terms" },
  { doc: "privacy", label: "Privacy Policy", to: "/privacy" },
] as const;

export default function Legal({ doc }: { doc: Doc }) {
  const deposit = useDeposit();
  const { user } = useAuth();
  const isStaff = user?.role === "admin" || user?.role === "super_admin";
  const { title, sections } = content(doc, deposit, isStaff);
  const tabbed = TABS.some((tab) => tab.doc === doc);
  const heading = tabbed ? "Terms of Service & Privacy Policy" : title;

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
      <Head title={title} />
      <PageHeader
        title={heading}
        description={tabbed ? `Effective ${effectiveDate}` : undefined}
      />
      {tabbed && (
        <nav
          aria-label="Terms and privacy"
          className="flex gap-2 border-b border-rule"
        >
          {TABS.map((tab) => (
            <Link
              key={tab.doc}
              to={tab.to}
              aria-current={tab.doc === doc ? "page" : undefined}
              className={`-mb-px inline-flex min-h-11 items-center border-b-2 px-3 font-medium transition-colors duration-ui ease-ui ${tab.doc === doc ? "border-brand text-brand-dark" : "border-transparent text-ink-muted hover:text-brand"}`}
            >
              {tab.label}
            </Link>
          ))}
        </nav>
      )}
      <Card className="px-5 py-2 sm:px-8">
        <Sections sections={sections} />
      </Card>
    </div>
  );
}
