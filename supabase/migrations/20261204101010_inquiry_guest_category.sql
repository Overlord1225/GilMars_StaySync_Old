-- The category the guest picked in the inquiry form. The keyword trigger still sets
-- category and original_category, so the two can be compared. NULL for older rows.
-- guard_staff_inquiry_update already stops staff from editing it.
ALTER TABLE public.inquiries
  ADD COLUMN guest_category public.inquiry_category;
