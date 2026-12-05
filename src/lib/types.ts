import type { Enums, Tables } from "./database.types";

export type UserRole = Enums<"user_role">;
export type ReservationStatus = Enums<"reservation_status">;
export type ReservationSource = Enums<"reservation_source">;
export type InquiryCategory = Enums<"inquiry_category">;
export type InquiryStatus = Enums<"inquiry_status">;
export type CategorySource = Enums<"category_source">;

export type Profile = Tables<"profiles">;
export type Unit = Tables<"units">;
export type Reservation = Tables<"reservations">;
export type Review = Tables<"reviews">;
export type PublicReview = Pick<
  Review,
  "rating" | "comment" | "first_name" | "created_at"
>;
export type Inquiry = Tables<"inquiries">;
export type InquiryReply = Tables<"inquiry_replies">;
export type ReservationStaffNote = Tables<"reservation_staff_notes">;
export type DeletionRequest = Tables<"account_deletion_requests">;
export type StaffNotification = Tables<"staff_notifications">;
export type BookingRule = Tables<"booking_rules">;
export type AuditLogEntry = Tables<"audit_log">;

export type AuthUser = {
  id: string;
  email: string | null;
  role: UserRole | null;
  is_active: boolean;
};

export type PaymentDetails = {
  gcash_name: string;
  gcash_number: string;
  gcash_qr: string | null;
  bank_name: string;
  bank_account_name: string;
  bank_account_number: string;
};
