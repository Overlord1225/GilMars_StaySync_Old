import { supabase } from "@/lib/supabase";
import { addDays, todayManila } from "@/lib/dates";
import type { Json } from "@/lib/database.types";
import type {
  AuditLogEntry,
  BookingRule,
  Inquiry,
  InquiryReply,
  StaffNotification,
  Profile,
  DeletionRequest,
  Reservation,
  ReservationStaffNote,
  Unit,
  PaymentDetails,
} from "@/lib/types";

export async function getActiveUnits(): Promise<Unit[]> {
  const { data, error } = await supabase
    .from("units")
    .select("*")
    .eq("is_active", true)
    .order("name");
  if (error) throw error;
  return data;
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function getUnitById(id: string): Promise<Unit | null> {
  // A malformed id would make Postgres return a 400 instead of "no row".
  if (!UUID_PATTERN.test(id)) return null;
  const { data, error } = await supabase
    .from("units")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function getBlockedDateRanges(
  unitId: string,
): Promise<
  { check_in: string; check_out: string; stay_type: string; source: string }[]
> {
  // From yesterday, so a stay checking out today still counts for turnover.
  const from = addDays(todayManila(), -1);
  const through = addDays(from, 730);
  const { data, error } = await supabase.rpc("get_booked_ranges", {
    p_unit_id: unitId,
    p_from: from,
    p_to: through,
  });
  if (error) throw error;
  return data;
}

export async function checkAvailability(
  unitId: string,
  checkIn: string,
  checkOut: string,
  stayType: "overnight" | "day_tour" = "overnight",
): Promise<boolean> {
  const { data, error } = await supabase.rpc("check_availability", {
    p_unit_id: unitId,
    p_check_in: checkIn,
    p_check_out: checkOut,
    p_stay_type: stayType,
  });
  if (error) throw error;
  return data;
}

export async function createReservationRequest(input: {
  unitId: string;
  checkIn: string;
  checkOut: string;
  numGuests: number;
  stayType?: "overnight" | "day_tour";
  termsVersion: string;
}): Promise<string> {
  const { data, error } = await supabase.rpc("create_reservation_request", {
    p_unit_id: input.unitId,
    p_check_in: input.checkIn,
    p_check_out: input.checkOut,
    p_num_guests: input.numGuests,
    p_stay_type: input.stayType ?? "overnight",
    p_terms_version: input.termsVersion,
  });
  if (error) throw error;
  return data;
}

export async function getReservationCreatedAt(
  id: string,
): Promise<string | null> {
  const { data, error } = await supabase
    .from("reservations")
    .select("created_at")
    .eq("id", id)
    .single();
  if (error) throw error;
  return data.created_at;
}

export async function getReservationsByGuest(
  guestId: string,
): Promise<Reservation[]> {
  const { data, error } = await supabase
    .from("reservations")
    .select("*")
    .eq("guest_id", guestId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data;
}

export async function cancelReservation(id: string): Promise<void> {
  const { error } = await supabase.rpc("cancel_reservation", {
    p_reservation_id: id,
  });
  if (error) throw error;
}

/** The only way to send an inquiry; signed-out visitors need name and email. */
export async function submitInquiry(input: {
  message: string;
  unitId: string;
  stayType: "overnight" | "day_tour" | null;
  guests: number | null;
  checkIn: string;
  checkOut: string;
  name: string | null;
  email: string | null;
}): Promise<void> {
  const { error } = await supabase.rpc("submit_inquiry", {
    p_message: input.message,
    p_unit_id: input.unitId,
    p_stay_type: input.stayType ?? undefined,
    p_guests: input.guests ?? undefined,
    p_check_in: input.checkIn || undefined,
    p_check_out: input.checkOut || undefined,
    p_name: input.name ?? undefined,
    p_email: input.email ?? undefined,
  });
  if (error) throw error;
}

export async function getInquiriesByGuest(guestId: string): Promise<Inquiry[]> {
  const { data, error } = await supabase
    .from("inquiries")
    .select("*")
    .eq("guest_id", guestId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data;
}

export async function getBookingRules() {
  const { data, error } = await supabase
    .from("booking_rules")
    .select("*")
    .eq("id", true)
    .single();
  if (error) throw error;
  return data;
}

export async function getStaffReservations(): Promise<Reservation[]> {
  const { data, error } = await supabase
    .from("reservations")
    .select("*")
    .order("check_in", { ascending: true });
  if (error) throw error;
  return data;
}

/** Arrival details by unit id. RLS limits a guest to units they have confirmed. */
export async function getUnitStayInfo(): Promise<Map<string, string>> {
  const { data, error } = await supabase
    .from("unit_stay_info")
    .select("unit_id, info");
  if (error) throw error;
  return new Map(data.map((row) => [row.unit_id, row.info]));
}

/** Empty text removes the arrival details. */
export async function saveUnitStayInfo(
  unitId: string,
  info: string,
): Promise<void> {
  const text = info.trim();
  const { error } = text
    ? await supabase.from("unit_stay_info").upsert({
        unit_id: unitId,
        info: text,
        updated_at: new Date().toISOString(),
      })
    : await supabase.from("unit_stay_info").delete().eq("unit_id", unitId);
  if (error) throw error;
}

export async function getReservationStaffNotes(): Promise<
  ReservationStaffNote[]
> {
  const { data, error } = await supabase
    .from("reservation_staff_notes")
    .select("*")
    .order("created_at", { ascending: true });
  if (error) throw error;
  return data;
}

export async function addReservationStaffNote(
  reservationId: string,
  note: string,
): Promise<void> {
  const { error } = await supabase
    .from("reservation_staff_notes")
    .insert({ reservation_id: reservationId, note });
  if (error) throw error;
}

export async function recordReservationDeposit(input: {
  reservationId: string;
  method: "GCash" | "Bank transfer";
  reference: string;
  amount: number;
}): Promise<void> {
  const { error } = await supabase.rpc("record_deposit", {
    p_reservation_id: input.reservationId,
    p_method: input.method,
    p_reference: input.reference,
    p_amount: input.amount,
  });
  if (error) throw error;
}

export async function submitDepositReference(input: {
  reservationId: string;
  method: "GCash" | "Bank transfer";
  reference: string;
}): Promise<void> {
  const { error } = await supabase.rpc("submit_deposit_reference", {
    p_reservation_id: input.reservationId,
    p_method: input.method,
    p_reference: input.reference,
  });
  if (error) throw error;
}

export async function getPaymentDetails(): Promise<PaymentDetails> {
  const { data, error } = await supabase
    .from("payment_details")
    .select(
      "gcash_name, gcash_number, gcash_qr, bank_name, bank_account_name, bank_account_number",
    )
    .single();
  if (error) throw error;
  return data;
}

export async function updatePaymentDetails(
  details: PaymentDetails,
): Promise<void> {
  const { error } = await supabase
    .from("payment_details")
    .update({ ...details, updated_at: new Date().toISOString() })
    .eq("id", true)
    .select("id")
    .single();
  if (error) throw error;
}

export async function confirmReservation(id: string): Promise<void> {
  const { error } = await supabase.rpc("confirm_reservation", {
    p_reservation_id: id,
  });
  if (error) throw error;
}

/** Confirms, then emails StaySync guests. A failed email never undoes the booking. */
export async function confirmAndNotify(
  id: string,
  source: Reservation["source"],
): Promise<"sent" | "not_sent" | "not_needed"> {
  await confirmReservation(id);
  if (source !== "staysync") return "not_needed";
  try {
    await sendConfirmationEmail(id);
    return "sent";
  } catch {
    return "not_sent";
  }
}

export async function rejectReservation(
  id: string,
  note: string,
): Promise<void> {
  const { error } = await supabase.rpc("reject_reservation", {
    p_reservation_id: id,
    p_note: note || undefined,
  });
  if (error) throw error;
}

export async function addAirbnbReservation(input: {
  unitId: string;
  guestName: string;
  checkIn: string;
  checkOut: string;
  guests: number;
  notes: string | null;
  stayType: "overnight" | "day_tour";
}): Promise<string> {
  const { data, error } = await supabase.rpc("add_airbnb_booking", {
    p_unit_id: input.unitId,
    p_guest_name: input.guestName,
    p_check_in: input.checkIn,
    p_check_out: input.checkOut,
    p_num_guests: input.guests,
    p_notes: input.notes ?? undefined,
    p_stay_type: input.stayType,
  });
  if (error) throw error;
  return data.id;
}

export async function addDateBlock(input: {
  unitId: string;
  reason: string;
  start: string;
  end: string;
}): Promise<string> {
  const { data, error } = await supabase.rpc("add_date_block", {
    p_unit_id: input.unitId,
    p_reason: input.reason,
    p_start: input.start,
    p_end: input.end,
  });
  if (error) throw error;
  return data.id;
}

export async function rescheduleReservation(input: {
  reservationId: string;
  checkIn: string;
  checkOut: string;
  unitId: string;
  reason: string;
}): Promise<void> {
  const { error } = await supabase.rpc("reschedule_reservation", {
    p_reservation_id: input.reservationId,
    p_new_check_in: input.checkIn,
    p_new_check_out: input.checkOut,
    p_new_unit_id: input.unitId,
    p_reason: input.reason,
  });
  if (error) throw error;
}

export async function updateReservationStatus(
  id: string,
  status: "cancelled" | "completed",
): Promise<void> {
  const { error } = await supabase.rpc("staff_update_reservation_status", {
    p_reservation_id: id,
    p_status: status,
  });
  if (error) throw error;
}

/** Hidden ("deleted") rows are left out. */
export async function getAllInquiries(): Promise<Inquiry[]> {
  const { data, error } = await supabase
    .from("inquiries")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data.filter((row) => !row.deleted_at);
}

export async function hideInquiry(id: string): Promise<void> {
  const { error } = await supabase.rpc("hide_inquiry", { p_inquiry_id: id });
  if (error) throw error;
}

export async function updateInquiry(
  id: string,
  updates: Pick<Inquiry, "status">,
): Promise<void> {
  const { error } = await supabase
    .from("inquiries")
    .update(updates)
    .eq("id", id);
  if (error) throw error;
}

export async function getAllProfiles(): Promise<Profile[]> {
  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .order("full_name");
  if (error) throw error;
  return data;
}

export async function getAllUnits(): Promise<Unit[]> {
  const { data, error } = await supabase
    .from("units")
    .select("*")
    .order("name");
  if (error) throw error;
  return data;
}

export async function deleteStorageObjects(
  bucket: string,
  paths: string[],
): Promise<void> {
  if (paths.length === 0) return;
  const { error } = await supabase.storage.from(bucket).remove(paths);
  if (error) throw error;
}

export async function saveUnit(
  unit: Omit<Unit, "id" | "created_at" | "updated_at" | "is_protected"> & {
    id?: string;
  },
): Promise<string> {
  if (unit.id) {
    const { error } = await supabase
      .from("units")
      .update(unit)
      .eq("id", unit.id);
    if (error) throw error;
    return unit.id;
  }
  const { data, error } = await supabase
    .from("units")
    .insert(unit as any)
    .select("id")
    .single();
  if (error) throw error;
  return data.id;
}

export async function saveBookingRules(
  input: Pick<
    BookingRule,
    | "min_advance_days"
    | "deposit_amount"
    | "pending_expiry_hours"
    | "max_stay_nights"
    | "max_advance_days"
  >,
): Promise<void> {
  const { error } = await supabase
    .from("booking_rules")
    .update(input)
    .eq("id", true);
  if (error) throw error;
}

export async function expireStaleRequests(): Promise<number> {
  const { data, error } = await supabase.rpc("expire_stale_requests");
  if (error) throw error;
  return data;
}

export const AUDIT_PAGE_SIZE = 25;

export type AuditFilters = {
  actor: string;
  action: string;
  /** Asia/Manila dates, 'YYYY-MM-DD'. `to` is inclusive. */
  from: string;
  to: string;
};

const likeEscape = (text: string) => text.replace(/[\\%_]/g, "\\$&");

function filteredAudit(filters: AuditFilters) {
  let query = supabase.from("audit_log").select("*", { count: "exact" });
  if (filters.actor.trim())
    query = query.ilike("actor_email", `%${likeEscape(filters.actor.trim())}%`);
  if (filters.action.trim())
    query = query.ilike("action", `%${likeEscape(filters.action.trim())}%`);
  if (filters.from)
    query = query.gte("created_at", `${filters.from}T00:00:00+08:00`);
  if (filters.to)
    query = query.lt("created_at", `${addDays(filters.to, 1)}T00:00:00+08:00`);
  return query.order("created_at", { ascending: false });
}

export async function getAuditLog(
  page: number,
  filters: AuditFilters,
): Promise<{
  rows: AuditLogEntry[];
  total: number;
  dayTourIds: Set<string>;
}> {
  const from = (page - 1) * AUDIT_PAGE_SIZE;
  const { data, error, count } = await filteredAudit(filters).range(
    from,
    from + AUDIT_PAGE_SIZE - 1,
  );
  if (error) throw error;
  const rows = data ?? [];
  // The log keeps only the stored dates, and a day tour is stored as two.
  const ids = rows.flatMap((row) =>
    row.target_table === "reservations" && row.target_id ? [row.target_id] : [],
  );
  const tours = ids.length
    ? await supabase
        .from("reservations")
        .select("id")
        .eq("stay_type", "day_tour")
        .in("id", ids)
    : null;
  if (tours?.error) throw tours.error;
  return {
    rows,
    total: count ?? 0,
    dayTourIds: new Set(tours?.data?.map((row) => row.id)),
  };
}

export async function auditLog(input: {
  action: string;
  targetTable?: string;
  targetId?: string;
  targetDetails?: Json;
}): Promise<void> {
  const { error } = await supabase.rpc("log_staff_action", {
    p_action: input.action,
    p_target_table: input.targetTable,
    p_target_id: input.targetId,
    p_target_details: input.targetDetails,
  });
  if (error) throw error;
}

export async function getInquiryReplies(): Promise<InquiryReply[]> {
  const { data, error } = await supabase
    .from("inquiry_replies")
    .select("*")
    .order("created_at", { ascending: true });
  if (error) throw error;
  return data;
}

/** A guest sees only their own request; an admin sees all of them. */
export async function getDeletionRequests(): Promise<DeletionRequest[]> {
  const { data, error } = await supabase
    .from("account_deletion_requests")
    .select("*");
  if (error) throw error;
  return data;
}

export async function requestAccountDeletion(reason: string): Promise<void> {
  const { error } = await supabase
    .from("account_deletion_requests")
    .insert({ reason: reason.trim() || null });
  if (error) throw error;
}

export async function clearDeletionRequest(guestId: string): Promise<void> {
  const { error } = await supabase
    .from("account_deletion_requests")
    .delete()
    .eq("guest_id", guestId);
  if (error) throw error;
}

export async function addInquiryReply(
  inquiryId: string,
  staffId: string,
  message: string,
): Promise<void> {
  const { error } = await supabase
    .from("inquiry_replies")
    .insert({ inquiry_id: inquiryId, staff_id: staffId, message });
  if (error) throw error;
}

/** The signed-in guest's own reviews; staff get every review (RLS). */
export async function getReviews() {
  const { data, error } = await supabase.from("reviews").select("*");
  if (error) throw error;
  return data;
}

export async function getUnitReviews(unitId: string) {
  const { data, error } = await supabase.rpc("get_unit_reviews", {
    p_unit_id: unitId,
  });
  if (error) throw error;
  return data;
}

export async function submitReview(input: {
  reservationId: string;
  rating: number;
  comment: string;
}): Promise<void> {
  const { error } = await supabase.rpc("submit_review", {
    p_reservation_id: input.reservationId,
    p_rating: input.rating,
    p_comment: input.comment,
  });
  if (error) throw error;
}

export async function hideReview(id: string): Promise<void> {
  const { error } = await supabase.rpc("hide_review", { p_review_id: id });
  if (error) throw error;
}

/** Ids of reservations whose confirmation email went out (staff only). */
export async function getEmailedReservationIds(): Promise<Set<string>> {
  const { data, error } = await supabase
    .from("reservation_emails")
    .select("reservation_id")
    .not("sent_at", "is", null);
  if (error) throw error;
  return new Set(data.map((row) => row.reservation_id));
}

export async function sendConfirmationEmail(id: string): Promise<void> {
  const { error } = await supabase.functions.invoke("send-confirmation", {
    body: { reservationId: id },
  });
  if (error) throw error;
}

export async function addGuestInquiryReply(
  inquiryId: string,
  message: string,
): Promise<void> {
  const { error } = await supabase.rpc("add_guest_inquiry_reply", {
    p_inquiry_id: inquiryId,
    p_message: message,
  });
  if (error) throw error;
}

export const NOTIFICATION_LIMIT = 30;

export async function getStaffNotifications(): Promise<{
  rows: StaffNotification[];
  seenAt: string | null;
}> {
  const [list, seen] = await Promise.all([
    supabase
      .from("staff_notifications")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(NOTIFICATION_LIMIT),
    supabase.from("staff_notification_seen").select("seen_at").maybeSingle(),
  ]);
  if (list.error) throw list.error;
  if (seen.error) throw seen.error;
  return { rows: list.data, seenAt: seen.data?.seen_at ?? null };
}

export async function markStaffNotificationsSeen(): Promise<void> {
  const { error } = await supabase.rpc("mark_staff_notifications_seen");
  if (error) throw error;
}
