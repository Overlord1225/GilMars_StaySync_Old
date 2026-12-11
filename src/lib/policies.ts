// Bump when privacy/terms text changes materially so consent can be re-collected.
export const POLICY_VERSION = "2026-12-08";

export const CHECK_IN_TIME = "2:00 PM";
export const CHECK_OUT_TIME = "12:00 noon";
export const STAY_HOURS = {
  overnight: `Check-in ${CHECK_IN_TIME}, check-out ${CHECK_OUT_TIME}`,
  day_tour: "8:00 AM to 5:00 PM",
} as const;
// Information only; not stored in booking_rules. The security deposit is
// collected at check-in; the cleaning fee applies only if the room is left dirty.
export const SECURITY_DEPOSIT = 500;
export const CLEANING_FEE = 500;
export const CONTACT_EMAIL = "gilmarsairbnb@gmail.com";
export const SOCIAL_NAME = "GilMar's Home Airbnb";
export const FACEBOOK_URL =
  "https://www.facebook.com/profile.php?id=61561190078493";
export const BUSINESS_NAME = "GilMars Airbnb";
export const BUSINESS_ADDRESS =
  "SMDC Cheers Residences, Marilao, Philippines 3019";
/** Shown only until booking_rules loads. */
export const DEFAULT_DOWN_PAYMENT = 899;
