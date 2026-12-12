import { Link } from "react-router-dom";
import { useAuth } from "@/features/auth/useAuth";
import { accountLinks, exploreLinks } from "@/components/layout/siteNav";
import { todayManila } from "@/lib/dates";
import { BrandMark } from "@/components/ui/BrandMark";
import { CONTACT_EMAIL, FACEBOOK_URL, SOCIAL_NAME } from "@/lib/policies";

const linkClass =
  "inline-flex min-h-11 min-w-11 items-center rounded-control text-on-band/80 transition-colors hover:text-on-band hover:underline";

function Column({
  title,
  links,
  className,
}: {
  title: string;
  links: { label: string; to: string }[];
  className?: string;
}) {
  const id = `footer-${title.toLowerCase().replace(/\W+/g, "-")}`;
  return (
    <nav aria-labelledby={id} className={className}>
      <h2 id={id} className="font-heading text-lg font-medium text-on-band">
        {title}
      </h2>
      <ul
        className={`mt-2 ${className ? "grid grid-cols-2 gap-x-6 lg:block" : ""}`}
      >
        {links.map((l) => (
          <li key={`${l.to}-${l.label}`}>
            <Link to={l.to} className={linkClass}>
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function SiteFooter() {
  const { user } = useAuth();
  const role = user?.is_active && user.role ? user.role : null;
  const year = todayManila().slice(0, 4);

  return (
    <>
      <footer className="bg-band px-4 py-8 sm:py-12 text-sm text-on-band sm:px-6 lg:px-8">
        <div className="mx-auto grid max-w-7xl grid-cols-2 gap-x-6 gap-y-6 sm:gap-y-8 lg:grid-cols-4">
          <div className="col-span-2 space-y-3 lg:col-span-1">
            <Link
              to="/"
              className="inline-flex min-h-11 items-center gap-2 rounded-control"
            >
              <BrandMark className="h-9 w-auto text-on-band" />
              <span className="font-heading text-xl font-medium text-on-band">
                GilMars StaySync
              </span>
            </Link>
            <p className="hidden max-w-xs text-on-band/80 sm:block">
              Reserve a GilMars stay and contact our team about dates and
              reservations.
            </p>
            <p className="text-on-band/80">
              <a
                href={`mailto:${CONTACT_EMAIL}`}
                className="inline-flex min-h-11 items-center hover:text-on-band hover:underline"
              >
                {CONTACT_EMAIL}
              </a>
              <br />
              <a
                href={FACEBOOK_URL}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-11 items-center underline hover:text-on-band"
              >
                Facebook
              </a>
              : {SOCIAL_NAME}
            </p>
          </div>
          <Column title="Explore" links={exploreLinks} />
          <Column
            title={role ? "Your account" : "Get started"}
            links={accountLinks(role)}
          />
          <Column
            className="col-span-2 lg:col-span-1"
            title="Guest resources"
            links={[
              // Staff do not send inquiries.
              ...(role && role !== "guest"
                ? []
                : [{ label: "Inquire now", to: "/inquire" }]),
              { label: "House rules", to: "/house-rules" },
              { label: "Cancellation policy", to: "/cancellation-policy" },
              { label: "Terms of Service & Privacy Policy", to: "/terms" },
            ]}
          />
        </div>
        <div className="mx-auto mt-8 flex max-w-7xl flex-col gap-1 border-t border-on-band/20 pt-4 text-xs text-on-band/80 sm:flex-row sm:justify-between">
          <p>© {year} GilMars StaySync</p>
          <p>All dates and times are Asia/Manila.</p>
        </div>
      </footer>
    </>
  );
}
