import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { Card } from "@/components/ui/Card";
import { Head } from "@/components/ui/Head";
import { PageHeader } from "@/components/ui/PageHeader";
import { useAuth } from "@/features/auth/useAuth";
import { getBookingRules } from "@/lib/db";
import { formatCurrency } from "@/lib/format";
import {
  CHECK_IN_TIME,
  CHECK_OUT_TIME,
  CONTACT_EMAIL,
  POLICY_VERSION,
} from "@/lib/policies";

type Section = { title: string; body: ReactNode };
type Part = { id: string; title: string; sections: Section[] };
type Doc = "terms-privacy" | "cancellation" | "house-rules";

function useDeposit() {
  const [amount, setAmount] = useState(1000);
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

function clauses(items: string[]) {
  return (
    <div className="space-y-2">
      {items.map((item) => (
        <p key={item}>{item}</p>
      ))}
    </div>
  );
}

function content(
  doc: Doc,
  deposit: string,
  isStaff: boolean,
): { title: string; sections?: Section[]; parts?: Part[] } {
  switch (doc) {
    case "terms-privacy":
      return {
        title: "Terms of Service and Privacy Policy",
        parts: [
          {
            id: "terms",
            title: "Terms of Service",
            sections: [
              {
                title: "Acceptance and definitions",
                body: clauses([
                  "These Terms of Service govern the use of StaySync, the reservation and inquiry system of GilMars.",
                  "“GilMars” means the owner and operator of the listed stays. “Guest” means a person who inquires about or reserves a stay. “Reservation” means a request for an overnight stay or day tour. “Down Payment” means the fixed amount required to confirm a direct Reservation.",
                  "By submitting a Reservation request, the Guest agrees to these Terms and to the Privacy Policy below.",
                ]),
              },
              {
                title: "Accounts",
                body: clauses([
                  "The Guest shall provide accurate information and keep sign-in details confidential.",
                  "GilMars may deactivate an account that misuses the service.",
                ]),
              },
              {
                title: "Reservations and payment",
                body: clauses([
                  "A Pending request does not hold any date. GilMars confirms a Reservation after verifying the Down Payment.",
                  `A non-refundable Down Payment of ${deposit} must be paid and verified before a direct Reservation is confirmed.`,
                  "A payment received after the dates are taken or after the request has closed is returned to the Guest.",
                  "StaySync does not process payments. The Guest pays by GCash or bank transfer to the accounts shown and submits the reference number.",
                  "The balance is due on or before check-in. The Guest meets GilMars staff at the clubhouse to sign the contract and complete payment.",
                  "The Guest shall present valid identification at check-in. Unregistered guests are not permitted.",
                  "Only Confirmed Reservations block dates. The check-out day is not counted as a night, so consecutive stays are permitted.",
                  "Same-day Reservations are not accepted. The check-in date must meet the advance notice period shown in the calendar.",
                ]),
              },
              {
                title: "Cancellation and house rules",
                body: (
                  <p>
                    The{" "}
                    <Link
                      className="text-brand underline"
                      to="/cancellation-policy"
                    >
                      Cancellation Policy
                    </Link>{" "}
                    and{" "}
                    <Link className="text-brand underline" to="/house-rules">
                      House Rules
                    </Link>{" "}
                    form part of these Terms.
                  </p>
                ),
              },
              {
                title: "Liability",
                body: clauses([
                  "GilMars takes reasonable care to keep availability accurate but does not guarantee that StaySync is free of error or always available.",
                  "GilMars is not liable for loss caused by events beyond its reasonable control.",
                ]),
              },
            ],
          },
          {
            id: "privacy",
            title: "Privacy Policy",
            sections: [
              {
                title: "Personal information controller",
                body: "GilMars determines the purpose and manner of processing personal data collected through StaySync, in accordance with the Data Privacy Act of 2012 (Republic Act No. 10173).",
              },
              {
                title: "Information collected",
                body: list([
                  "Account data: name and email address, or the Google account name and email address when signing in with Google.",
                  "Reservation data: requested dates, unit, number of guests, notes, and payment records entered by staff.",
                  "Inquiry data: messages, preferred dates and the assigned category. For inquiries sent without an account, also the name and email address provided.",
                  "Activity records: staff actions on Reservations are logged for accountability.",
                ]),
              },
              {
                title: "Purpose of processing",
                body: "The data is used to create accounts, process Reservation requests, confirm bookings, respond to inquiries and maintain an accurate booking calendar. GilMars does not use the data for advertising and does not sell it.",
              },
              {
                title: "Disclosure",
                body: "Account, Reservation and inquiry data are available to GilMars staff and the owner. Supabase hosts the database and authentication as a service provider. Data is disclosed to other parties only when required by law.",
              },
              {
                title: "Retention",
                body: "Personal details are kept until 30 days after the check-out date. Afterwards, only a record of the stay (dates, unit and booking source) and the email address used to register or sign in are kept. A name and email address sent with an inquiry without an account are kept until their removal is requested.",
              },
              {
                title: "Rights of the data subject",
                body: list([
                  "To be informed of how personal data is processed.",
                  "To obtain access to a copy of the data.",
                  "To correct inaccurate or outdated data.",
                  "To object to processing, or to request erasure or blocking.",
                  "To receive the data in a usable format.",
                  "To file a complaint with the National Privacy Commission (privacy.gov.ph).",
                ]),
              },
              {
                title: "Contact and amendments",
                body: (
                  <div className="space-y-2">
                    <p>
                      To exercise these rights,{" "}
                      {isStaff ? (
                        "send an email to"
                      ) : (
                        <>
                          send a message through{" "}
                          <Link className="text-brand underline" to="/inquire">
                            Inquire now
                          </Link>
                          , or send an email to
                        </>
                      )}{" "}
                      <a
                        className="text-brand underline"
                        href={`mailto:${CONTACT_EMAIL}`}
                      >
                        {CONTACT_EMAIL}
                      </a>
                      .
                    </p>
                    <p>
                      GilMars may amend these Terms and this Policy. The current
                      version is {POLICY_VERSION}.
                    </p>
                  </div>
                ),
              },
            ],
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
            body: "Confirmed reservations may not be cancelled. The down payment is non-refundable, and the security deposit is not refunded for a cancelled reservation.",
          },
          {
            title: "Rescheduling",
            body: "A request to reschedule must be made at least 5 days before the reserved date and is subject to an additional fee of 30% of the rate. Please contact the GilMars team to arrange it.",
          },
        ],
      };
    case "house-rules":
      return {
        title: "House rules",
        sections: [
          {
            title: "Check-in and check-out",
            body: list([
              `Check-in is ${CHECK_IN_TIME}. Standard check-out is ${CHECK_OUT_TIME}, regardless of the check-in time.`,
              "No early or late check-in, and no late check-out. Additional hours cost ₱300 per hour.",
              "On check-in, meet staff at the clubhouse for contract signing and completion of payment.",
              "Turn off the air conditioning and TV at check-out.",
              "Keep to the maximum number of guests shown on each unit.",
            ]),
          },
          {
            title: "In the unit",
            body: list([
              "No pets.",
              "Strictly no smoking or vaping inside the unit.",
              "Alcohol is allowed. Please drink responsibly.",
              "No cooking inside the unit. Take-out food, snacks and drinks are allowed, and utensils are provided.",
              "Be considerate of noise, especially during quiet hours.",
              "Wear slippers inside the unit to keep it clean.",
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
              "A ₱500 security deposit is collected at check-in and refunded at check-out. It is not refunded for cancelled bookings.",
            ]),
          },
        ],
      };
  }
}

export default function Legal({ doc }: { doc: Doc }) {
  const deposit = useDeposit();
  const { user } = useAuth();
  const { hash } = useLocation();
  const isStaff = user?.role === "admin" || user?.role === "super_admin";
  const { title, sections, parts } = content(doc, deposit, isStaff);

  // The page loads lazily, so the #hash target appears after navigation.
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash]);

  // Section numbers run on across both parts.
  const offsets = parts?.map((_, index) =>
    parts.slice(0, index).reduce((sum, part) => sum + part.sections.length, 0),
  );

  const numbered = (items: Section[], offset: number, level: "h2" | "h3") => {
    const Heading = level;
    return items.map((section, index) => (
      <section key={section.title} className="border-t border-rule py-5">
        <Heading className="font-heading text-xl text-brand-dark">
          {offset + index + 1}. {section.title}
        </Heading>
        <div className="mt-2 text-sm leading-6 text-ink-muted">
          {section.body}
        </div>
      </section>
    ));
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
      <Head title={title} />
      <PageHeader title={title} description={`Version ${POLICY_VERSION}`} />
      <Card className="p-5 sm:p-8">
        {parts ? (
          <>
            <nav aria-label="On this page" className="flex flex-wrap gap-x-6">
              {parts.map((part, index) => (
                <Link
                  key={part.id}
                  to={`#${part.id}`}
                  className="inline-flex min-h-11 items-center font-medium text-brand underline"
                >
                  Part {index + 1}: {part.title}
                </Link>
              ))}
            </nav>
            {parts.map((part, index) => (
              <div key={part.id} id={part.id} className="scroll-mt-24 pt-6">
                <h2 className="mb-3 font-heading text-2xl text-brand-dark">
                  Part {index + 1}: {part.title}
                </h2>
                {numbered(part.sections, offsets?.[index] ?? 0, "h3")}
              </div>
            ))}
          </>
        ) : (
          numbered(sections ?? [], 0, "h2")
        )}
      </Card>
    </div>
  );
}
