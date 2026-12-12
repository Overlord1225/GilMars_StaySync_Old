-- A reservation keeps the price it was booked at. Changing a unit's rates no
-- longer changes existing bookings; only a change of unit, dates, guests or stay
-- type (a staff reschedule) reprices one.

ALTER TABLE public.reservations ADD COLUMN quoted_total numeric;

-- Mirrors stayTotal in src/lib/pricing.ts. NULL when the unit has no day tours.
CREATE FUNCTION public.stay_quote(
  p_unit_id uuid,
  p_stay_type text,
  p_guests integer,
  p_check_in date,
  p_check_out date
)
RETURNS numeric
LANGUAGE sql STABLE
SET search_path = public, pg_temp
AS $function$
  SELECT CASE WHEN p_stay_type = 'day_tour' THEN
      CASE
        WHEN p_guests <= 2 THEN u.day_tour_price
        WHEN p_guests = 3 THEN COALESCE(u.day_tour_price_3_guests, u.day_tour_price)
        ELSE COALESCE(u.day_tour_price_4_guests, u.day_tour_price)
             + COALESCE(u.day_tour_extra_guest_fee, 0) * (p_guests - 4)
      END
    ELSE (p_check_out - p_check_in) * CASE
        WHEN p_guests <= 2 THEN u.price_per_night
        WHEN p_guests = 3 THEN COALESCE(u.price_3_guests, u.price_per_night)
        ELSE COALESCE(u.price_4_guests, u.price_per_night)
             + COALESCE(u.extra_guest_fee, 0) * (p_guests - 4)
      END
    END
  FROM public.units AS u
  WHERE u.id = p_unit_id;
$function$;

REVOKE ALL ON FUNCTION public.stay_quote(uuid, text, integer, date, date)
  FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.set_quoted_total()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
  IF TG_OP = 'INSERT'
     OR (NEW.unit_id, NEW.stay_type, NEW.num_guests, NEW.check_in, NEW.check_out)
        IS DISTINCT FROM
        (OLD.unit_id, OLD.stay_type, OLD.num_guests, OLD.check_in, OLD.check_out) THEN
    NEW.quoted_total := CASE WHEN NEW.source = 'block'::public.reservation_source THEN NULL
      ELSE public.stay_quote(NEW.unit_id, NEW.stay_type, NEW.num_guests, NEW.check_in, NEW.check_out)
    END;
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.set_quoted_total() FROM PUBLIC, anon, authenticated;

-- Existing bookings get today's rates, which is what they show now.
ALTER TABLE public.reservations DISABLE TRIGGER USER;
UPDATE public.reservations
SET quoted_total = public.stay_quote(unit_id, stay_type, num_guests, check_in, check_out)
WHERE source <> 'block'::public.reservation_source;
ALTER TABLE public.reservations ENABLE TRIGGER USER;

-- Named to run after trg_guard_reservation_guest_update (triggers run in name order).
CREATE TRIGGER trg_quote_stay
  BEFORE INSERT OR UPDATE OF unit_id, stay_type, num_guests, check_in, check_out
  ON public.reservations
  FOR EACH ROW
  EXECUTE FUNCTION public.set_quoted_total();

-- The confirmation email states the stored price.
CREATE OR REPLACE FUNCTION public.confirmation_email_data(p_reservation_id uuid)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $function$
  SELECT jsonb_build_object(
    'email', p.email,
    'name', p.full_name,
    'reference', 'GM-' || upper(left(r.id::text, 8)),
    'room', u.name,
    'stay_type', r.stay_type,
    'check_in', r.check_in,
    'check_out', r.check_out,
    'guests', r.num_guests,
    'paid', COALESCE(r.deposit_amount, 0),
    'total', r.quoted_total
  )
  FROM public.reservations AS r
  JOIN public.profiles AS p ON p.id = r.guest_id
  JOIN public.units AS u ON u.id = r.unit_id
  WHERE r.id = p_reservation_id
    AND r.source = 'staysync'::public.reservation_source
    AND r.status = 'confirmed'::public.reservation_status;
$function$;
