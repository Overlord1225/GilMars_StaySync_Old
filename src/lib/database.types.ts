export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18";
  };
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: {
          extensions?: Json;
          operationName?: string;
          query?: string;
          variables?: Json;
        };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      payment_details: {
        Row: {
          bank_account_name: string;
          bank_account_number: string;
          bank_name: string;
          gcash_name: string;
          gcash_number: string;
          gcash_qr: string | null;
          id: boolean;
          updated_at: string;
        };
        Insert: { id?: boolean };
        Update: {
          bank_account_name?: string;
          bank_account_number?: string;
          bank_name?: string;
          gcash_name?: string;
          gcash_number?: string;
          gcash_qr?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      audit_log: {
        Row: {
          action: string;
          actor_email: string;
          actor_id: string;
          actor_role: Database["public"]["Enums"]["user_role"];
          created_at: string;
          id: string;
          target_details: Json | null;
          target_id: string | null;
          target_table: string | null;
        };
        Insert: {
          action: string;
          actor_email: string;
          actor_id: string;
          actor_role: Database["public"]["Enums"]["user_role"];
          created_at?: string;
          id?: string;
          target_details?: Json | null;
          target_id?: string | null;
          target_table?: string | null;
        };
        Update: {
          action?: string;
          actor_email?: string;
          actor_id?: string;
          actor_role?: Database["public"]["Enums"]["user_role"];
          created_at?: string;
          id?: string;
          target_details?: Json | null;
          target_id?: string | null;
          target_table?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "audit_log_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      booking_rules: {
        Row: {
          deposit_amount: number;
          id: boolean;
          max_advance_days: number;
          max_stay_nights: number;
          min_advance_days: number;
          pending_expiry_hours: number;
          updated_at: string | null;
        };
        Insert: {
          deposit_amount: number;
          id?: boolean;
          max_advance_days?: number;
          max_stay_nights?: number;
          min_advance_days: number;
          pending_expiry_hours?: number;
          updated_at?: string | null;
        };
        Update: {
          deposit_amount?: number;
          id?: boolean;
          max_advance_days?: number;
          max_stay_nights?: number;
          min_advance_days?: number;
          pending_expiry_hours?: number;
          updated_at?: string | null;
        };
        Relationships: [];
      };
      inquiry_replies: {
        Row: {
          created_at: string;
          from_guest: boolean;
          id: string;
          inquiry_id: string;
          message: string;
          staff_id: string;
        };
        Insert: {
          created_at?: string;
          from_guest?: boolean;
          id?: string;
          inquiry_id: string;
          message: string;
          staff_id: string;
        };
        Update: {
          created_at?: string;
          from_guest?: boolean;
          id?: string;
          inquiry_id?: string;
          message?: string;
          staff_id?: string;
        };
        Relationships: [];
      };
      guest_preferences: {
        Row: {
          arrival_note: string | null;
          contact_preference: string;
          guest_id: string;
          updated_at: string;
        };
        Insert: {
          arrival_note?: string | null;
          contact_preference?: string;
          guest_id?: string;
          updated_at?: string;
        };
        Update: {
          arrival_note?: string | null;
          contact_preference?: string;
          guest_id?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      account_deletion_requests: {
        Row: { created_at: string; guest_id: string; reason: string | null };
        Insert: {
          created_at?: string;
          guest_id?: string;
          reason?: string | null;
        };
        Update: {
          created_at?: string;
          guest_id?: string;
          reason?: string | null;
        };
        Relationships: [];
      };
      reply_templates: {
        Row: {
          body: string;
          created_at: string;
          created_by: string;
          id: string;
          title: string;
        };
        Insert: {
          body: string;
          created_at?: string;
          created_by?: string;
          id?: string;
          title: string;
        };
        Update: {
          body?: string;
          created_at?: string;
          created_by?: string;
          id?: string;
          title?: string;
        };
        Relationships: [];
      };
      unit_stay_info: {
        Row: { info: string; unit_id: string; updated_at: string };
        Insert: { info: string; unit_id: string; updated_at?: string };
        Update: { info?: string; unit_id?: string; updated_at?: string };
        Relationships: [];
      };
      staff_notifications: {
        Row: {
          created_at: string;
          id: string;
          inquiry_id: string | null;
          kind: string;
          reservation_id: string | null;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      staff_notification_seen: {
        Row: { seen_at: string; user_id: string };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      reservation_staff_notes: {
        Row: {
          created_at: string;
          id: string;
          note: string;
          reservation_id: string;
          staff_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          note: string;
          reservation_id: string;
          staff_id?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          note?: string;
          reservation_id?: string;
          staff_id?: string;
        };
        Relationships: [];
      };
      inquiries: {
        Row: {
          contact_email: string | null;
          contact_name: string | null;
          preferred_check_in: string | null;
          preferred_check_out: string | null;
          category: Database["public"]["Enums"]["inquiry_category"] | null;
          category_source: Database["public"]["Enums"]["category_source"];
          corrected_at: string | null;
          corrected_by: string | null;
          created_at: string | null;
          deleted_at: string | null;
          guest_category:
            Database["public"]["Enums"]["inquiry_category"] | null;
          guest_id: string | null;
          id: string;
          matched_keywords: string[];
          message: string;
          original_category:
            Database["public"]["Enums"]["inquiry_category"] | null;
          status: Database["public"]["Enums"]["inquiry_status"];
          subject: string | null;
          unit_id: string | null;
          updated_at: string | null;
        };
        Insert: {
          contact_email?: string | null;
          contact_name?: string | null;
          preferred_check_in?: string | null;
          preferred_check_out?: string | null;
          category?: Database["public"]["Enums"]["inquiry_category"] | null;
          category_source: Database["public"]["Enums"]["category_source"];
          corrected_at?: string | null;
          corrected_by?: string | null;
          created_at?: string | null;
          deleted_at?: string | null;
          guest_category?:
            Database["public"]["Enums"]["inquiry_category"] | null;
          guest_id: string | null;
          id: string;
          matched_keywords: string[];
          message: string;
          original_category?:
            Database["public"]["Enums"]["inquiry_category"] | null;
          status: Database["public"]["Enums"]["inquiry_status"];
          subject?: string | null;
          unit_id?: string | null;
          updated_at?: string | null;
        };
        Update: {
          contact_email?: string | null;
          contact_name?: string | null;
          preferred_check_in?: string | null;
          preferred_check_out?: string | null;
          category?: Database["public"]["Enums"]["inquiry_category"] | null;
          category_source?: Database["public"]["Enums"]["category_source"];
          corrected_at?: string | null;
          corrected_by?: string | null;
          created_at?: string | null;
          deleted_at?: string | null;
          guest_category?:
            Database["public"]["Enums"]["inquiry_category"] | null;
          guest_id?: string | null;
          id?: string;
          matched_keywords?: string[];
          message?: string;
          original_category?:
            Database["public"]["Enums"]["inquiry_category"] | null;
          status?: Database["public"]["Enums"]["inquiry_status"];
          subject?: string | null;
          unit_id?: string | null;
          updated_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "inquiries_corrected_by_fkey";
            columns: ["corrected_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "inquiries_guest_id_fkey";
            columns: ["guest_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "inquiries_unit_id_fkey";
            columns: ["unit_id"];
            isOneToOne: false;
            referencedRelation: "units";
            referencedColumns: ["id"];
          },
        ];
      };
      inquiry_keywords: {
        Row: {
          category: Database["public"]["Enums"]["inquiry_category"];
          created_at: string | null;
          id: string;
          is_active: boolean;
          keyword: string;
          language: string | null;
          weight: number;
        };
        Insert: {
          category: Database["public"]["Enums"]["inquiry_category"];
          created_at?: string | null;
          id: string;
          is_active: boolean;
          keyword: string;
          language?: string | null;
          weight: number;
        };
        Update: {
          category?: Database["public"]["Enums"]["inquiry_category"];
          created_at?: string | null;
          id?: string;
          is_active?: boolean;
          keyword?: string;
          language?: string | null;
          weight?: number;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          created_at: string | null;
          deactivated_at: string | null;
          deactivation_reason: string | null;
          email: string;
          full_name: string;
          id: string;
          is_active: boolean;
          role: Database["public"]["Enums"]["user_role"];
          updated_at: string | null;
        };
        Insert: {
          created_at?: string | null;
          deactivated_at?: string | null;
          deactivation_reason?: string | null;
          email: string;
          full_name: string;
          id: string;
          is_active: boolean;
          role: Database["public"]["Enums"]["user_role"];
          updated_at?: string | null;
        };
        Update: {
          created_at?: string | null;
          deactivated_at?: string | null;
          deactivation_reason?: string | null;
          email?: string;
          full_name?: string;
          id?: string;
          is_active?: boolean;
          role?: Database["public"]["Enums"]["user_role"];
          updated_at?: string | null;
        };
        Relationships: [];
      };
      reviews: {
        Row: {
          comment: string | null;
          created_at: string;
          first_name: string | null;
          guest_id: string;
          hidden_at: string | null;
          id: string;
          rating: number;
          reservation_id: string;
          unit_id: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      reservation_emails: {
        Row: {
          claimed_at: string;
          reservation_id: string;
          sent_at: string | null;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      reservations: {
        Row: {
          check_in: string;
          check_out: string;
          created_at: string | null;
          deposit_amount: number | null;
          guest_id: string | null;
          id: string;
          manual_guest_name: string | null;
          notes: string | null;
          num_guests: number;
          paid_at: string | null;
          payment_method: string | null;
          payment_reference: string | null;
          rejection_reason: string | null;
          rescheduled_at: string | null;
          stay_type: string;
          terms_accepted_at: string | null;
          terms_version: string | null;
          reviewed_at: string | null;
          reviewed_by: string | null;
          source: Database["public"]["Enums"]["reservation_source"];
          status: Database["public"]["Enums"]["reservation_status"];
          unit_id: string;
          updated_at: string | null;
        };
        Insert: {
          check_in: string;
          check_out: string;
          created_at?: string | null;
          deposit_amount?: number | null;
          guest_id?: string | null;
          id: string;
          manual_guest_name?: string | null;
          notes?: string | null;
          num_guests: number;
          paid_at?: string | null;
          payment_method?: string | null;
          payment_reference?: string | null;
          rejection_reason?: string | null;
          rescheduled_at?: string | null;
          stay_type?: string;
          terms_accepted_at?: string | null;
          terms_version?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          source: Database["public"]["Enums"]["reservation_source"];
          status: Database["public"]["Enums"]["reservation_status"];
          unit_id: string;
          updated_at?: string | null;
        };
        Update: {
          check_in?: string;
          check_out?: string;
          created_at?: string | null;
          deposit_amount?: number | null;
          guest_id?: string | null;
          id?: string;
          manual_guest_name?: string | null;
          notes?: string | null;
          num_guests?: number;
          paid_at?: string | null;
          payment_method?: string | null;
          payment_reference?: string | null;
          rejection_reason?: string | null;
          rescheduled_at?: string | null;
          stay_type?: string;
          terms_accepted_at?: string | null;
          terms_version?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          source?: Database["public"]["Enums"]["reservation_source"];
          status?: Database["public"]["Enums"]["reservation_status"];
          unit_id?: string;
          updated_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "reservations_guest_id_fkey";
            columns: ["guest_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reservations_reviewed_by_fkey";
            columns: ["reviewed_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reservations_unit_id_fkey";
            columns: ["unit_id"];
            isOneToOne: false;
            referencedRelation: "units";
            referencedColumns: ["id"];
          },
        ];
      };
      test_inquiries: {
        Row: {
          created_at: string | null;
          expected_category: Database["public"]["Enums"]["inquiry_category"];
          id: string;
          language: string;
          message: string;
        };
        Insert: {
          created_at?: string | null;
          expected_category: Database["public"]["Enums"]["inquiry_category"];
          id?: string;
          language: string;
          message: string;
        };
        Update: {
          created_at?: string | null;
          expected_category?: Database["public"]["Enums"]["inquiry_category"];
          id?: string;
          language?: string;
          message?: string;
        };
        Relationships: [];
      };
      units: {
        Row: {
          is_protected: boolean;
          amenities: string[];
          capacity: number;
          created_at: string | null;
          description: string | null;
          id: string;
          image_urls: string[];
          is_active: boolean;
          name: string;
          price_per_night: number;
          price_3_guests: number | null;
          price_4_guests: number | null;
          extra_guest_fee: number | null;
          day_tour_price: number | null;
          day_tour_price_3_guests: number | null;
          day_tour_price_4_guests: number | null;
          day_tour_extra_guest_fee: number | null;
          updated_at: string | null;
        };
        Insert: {
          is_protected?: boolean;
          amenities: string[];
          capacity: number;
          created_at?: string | null;
          description?: string | null;
          id: string;
          image_urls: string[];
          is_active: boolean;
          name: string;
          price_per_night: number;
          price_3_guests?: number | null;
          price_4_guests?: number | null;
          extra_guest_fee?: number | null;
          day_tour_price?: number | null;
          day_tour_price_3_guests?: number | null;
          day_tour_price_4_guests?: number | null;
          day_tour_extra_guest_fee?: number | null;
          updated_at?: string | null;
        };
        Update: {
          is_protected?: boolean;
          amenities?: string[];
          capacity?: number;
          created_at?: string | null;
          description?: string | null;
          id?: string;
          image_urls?: string[];
          is_active?: boolean;
          name?: string;
          price_per_night?: number;
          price_3_guests?: number | null;
          price_4_guests?: number | null;
          extra_guest_fee?: number | null;
          day_tour_price?: number | null;
          day_tour_price_3_guests?: number | null;
          day_tour_price_4_guests?: number | null;
          day_tour_extra_guest_fee?: number | null;
          updated_at?: string | null;
        };
        Relationships: [];
      };
    };
    Views: {
      live_categorization_stats: {
        Row: {
          auto_accept_pct: number | null;
          corrected: number | null;
          total_inquiries: number | null;
        };
        Relationships: [];
      };
    };
    Functions: {
      mark_staff_notifications_seen: { Args: never; Returns: undefined };
      add_guest_inquiry_reply: {
        Args: { p_inquiry_id: string; p_message: string };
        Returns: undefined;
      };
      submit_inquiry: {
        Args: {
          p_category?: Database["public"]["Enums"]["inquiry_category"];
          p_check_in?: string;
          p_check_out?: string;
          p_email?: string;
          p_message: string;
          p_name?: string;
          p_subject?: string;
          p_unit_id?: string;
        };
        Returns: undefined;
      };
      log_staff_action: {
        Args: {
          p_action: string;
          p_target_details?: Json;
          p_target_id?: string;
          p_target_table?: string;
        };
        Returns: undefined;
      };
      add_airbnb_booking: {
        Args: {
          p_booked_at?: string;
          p_check_in: string;
          p_check_out: string;
          p_guest_name: string;
          p_notes?: string;
          p_num_guests?: number;
          p_stay_type?: string;
          p_unit_id: string;
        };
        Returns: {
          check_in: string;
          check_out: string;
          created_at: string | null;
          deposit_amount: number | null;
          guest_id: string | null;
          id: string;
          manual_guest_name: string | null;
          notes: string | null;
          num_guests: number;
          paid_at: string | null;
          payment_method: string | null;
          payment_reference: string | null;
          rescheduled_at: string | null;
          stay_type: string;
          reviewed_at: string | null;
          reviewed_by: string | null;
          source: Database["public"]["Enums"]["reservation_source"];
          status: Database["public"]["Enums"]["reservation_status"];
          unit_id: string;
          updated_at: string | null;
        };
        SetofOptions: {
          from: "*";
          to: "reservations";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      add_date_block: {
        Args: {
          p_end: string;
          p_reason: string;
          p_start: string;
          p_unit_id: string;
        };
        Returns: {
          check_in: string;
          check_out: string;
          created_at: string | null;
          deposit_amount: number | null;
          guest_id: string | null;
          id: string;
          manual_guest_name: string | null;
          notes: string | null;
          num_guests: number;
          paid_at: string | null;
          payment_method: string | null;
          payment_reference: string | null;
          rescheduled_at: string | null;
          stay_type: string;
          reviewed_at: string | null;
          reviewed_by: string | null;
          source: Database["public"]["Enums"]["reservation_source"];
          status: Database["public"]["Enums"]["reservation_status"];
          unit_id: string;
          updated_at: string | null;
        };
        SetofOptions: {
          from: "*";
          to: "reservations";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      expire_stale_requests: {
        Args: never;
        Returns: number;
      };
      cancel_reservation: {
        Args: { p_reservation_id: string };
        Returns: undefined;
      };
      check_availability: {
        Args: {
          p_check_in: string;
          p_check_out: string;
          p_unit_id: string;
          p_stay_type?: string;
        };
        Returns: boolean;
      };
      confirm_reservation: {
        Args: { p_reservation_id: string };
        Returns: {
          check_in: string;
          check_out: string;
          created_at: string | null;
          deposit_amount: number | null;
          guest_id: string | null;
          id: string;
          manual_guest_name: string | null;
          notes: string | null;
          num_guests: number;
          paid_at: string | null;
          payment_method: string | null;
          payment_reference: string | null;
          rescheduled_at: string | null;
          stay_type: string;
          reviewed_at: string | null;
          reviewed_by: string | null;
          source: Database["public"]["Enums"]["reservation_source"];
          status: Database["public"]["Enums"]["reservation_status"];
          unit_id: string;
          updated_at: string | null;
        };
        SetofOptions: {
          from: "*";
          to: "reservations";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      create_reservation_request: {
        Args: {
          p_check_in: string;
          p_check_out: string;
          p_notes?: string;
          p_num_guests: number;
          p_stay_type?: string;
          p_terms_version?: string;
          p_unit_id: string;
        };
        Returns: string;
      };
      hide_inquiry: {
        Args: { p_inquiry_id: string };
        Returns: undefined;
      };
      submit_deposit_reference: {
        Args: {
          p_method: string;
          p_reference: string;
          p_reservation_id: string;
        };
        Returns: undefined;
      };
      get_booked_ranges: {
        Args: { p_from: string; p_to: string; p_unit_id: string };
        Returns: {
          check_in: string;
          check_out: string;
          stay_type: string;
          source: Database["public"]["Enums"]["reservation_source"];
        }[];
      };
      get_calendar_month: {
        Args: { p_month: string; p_unit_id: string };
        Returns: {
          check_in: string;
          check_out: string;
          deposit_amount: number;
          guest_display_name: string;
          guest_id: string;
          id: string;
          manual_guest_name: string;
          notes: string;
          num_guests: number;
          paid_at: string;
          payment_method: string;
          payment_reference: string;
          source: Database["public"]["Enums"]["reservation_source"];
          status: Database["public"]["Enums"]["reservation_status"];
          stay_type: string;
          unit_id: string;
        }[];
      };
      is_staff: { Args: never; Returns: boolean };
      is_super_admin: { Args: never; Returns: boolean };
      manila_today: { Args: never; Returns: string };
      record_deposit: {
        Args: {
          p_amount?: number;
          p_method: string;
          p_paid_at?: string;
          p_reference: string;
          p_reservation_id: string;
        };
        Returns: {
          check_in: string;
          check_out: string;
          created_at: string | null;
          deposit_amount: number | null;
          guest_id: string | null;
          id: string;
          manual_guest_name: string | null;
          notes: string | null;
          num_guests: number;
          paid_at: string | null;
          payment_method: string | null;
          payment_reference: string | null;
          rescheduled_at: string | null;
          stay_type: string;
          reviewed_at: string | null;
          reviewed_by: string | null;
          source: Database["public"]["Enums"]["reservation_source"];
          status: Database["public"]["Enums"]["reservation_status"];
          unit_id: string;
          updated_at: string | null;
        };
        SetofOptions: {
          from: "*";
          to: "reservations";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      submit_review: {
        Args: {
          p_reservation_id: string;
          p_rating: number;
          p_comment?: string;
        };
        Returns: undefined;
      };
      get_unit_reviews: {
        Args: { p_unit_id: string };
        Returns: {
          rating: number;
          comment: string | null;
          first_name: string | null;
          created_at: string;
        }[];
      };
      hide_review: {
        Args: { p_review_id: string };
        Returns: undefined;
      };
      reject_reservation: {
        Args: { p_note?: string; p_reservation_id: string };
        Returns: {
          check_in: string;
          check_out: string;
          created_at: string | null;
          deposit_amount: number | null;
          guest_id: string | null;
          id: string;
          manual_guest_name: string | null;
          notes: string | null;
          num_guests: number;
          paid_at: string | null;
          payment_method: string | null;
          payment_reference: string | null;
          rescheduled_at: string | null;
          stay_type: string;
          reviewed_at: string | null;
          reviewed_by: string | null;
          source: Database["public"]["Enums"]["reservation_source"];
          status: Database["public"]["Enums"]["reservation_status"];
          unit_id: string;
          updated_at: string | null;
        };
        SetofOptions: {
          from: "*";
          to: "reservations";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      reschedule_reservation: {
        Args: {
          p_new_check_in: string;
          p_new_check_out: string;
          p_new_unit_id?: string;
          p_reason?: string;
          p_reservation_id: string;
        };
        Returns: {
          check_in: string;
          check_out: string;
          created_at: string | null;
          deposit_amount: number | null;
          guest_id: string | null;
          id: string;
          manual_guest_name: string | null;
          notes: string | null;
          num_guests: number;
          paid_at: string | null;
          payment_method: string | null;
          payment_reference: string | null;
          rescheduled_at: string | null;
          stay_type: string;
          reviewed_at: string | null;
          reviewed_by: string | null;
          source: Database["public"]["Enums"]["reservation_source"];
          status: Database["public"]["Enums"]["reservation_status"];
          unit_id: string;
          updated_at: string | null;
        };
        SetofOptions: {
          from: "*";
          to: "reservations";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      staff_update_reservation_status: {
        Args: {
          p_reservation_id: string;
          p_status: Database["public"]["Enums"]["reservation_status"];
        };
        Returns: undefined;
      };
    };
    Enums: {
      category_source: "auto" | "admin";
      inquiry_category:
        | "booking_request"
        | "availability_inquiry"
        | "general_question"
        | "complaint";
      inquiry_status: "new" | "in_progress" | "resolved";
      reservation_source: "staysync" | "airbnb" | "block";
      reservation_status:
        "pending" | "confirmed" | "rejected" | "cancelled" | "completed";
      user_role: "guest" | "admin" | "super_admin";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  "public"
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      category_source: ["auto", "admin"],
      inquiry_category: [
        "booking_request",
        "availability_inquiry",
        "general_question",
        "complaint",
      ],
      inquiry_status: ["new", "in_progress", "resolved"],
      reservation_source: ["staysync", "airbnb", "block"],
      reservation_status: [
        "pending",
        "confirmed",
        "rejected",
        "cancelled",
        "completed",
      ],
      user_role: ["guest", "admin", "super_admin"],
    },
  },
} as const;
