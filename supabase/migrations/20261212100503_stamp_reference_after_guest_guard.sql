-- The guest update guard rejects any column a guest did not set themselves. Triggers run
-- in name order, so the reference stamp must be named to run after that guard.
ALTER TRIGGER reservations_stamp_reference ON public.reservations
  RENAME TO trg_stamp_reference;
