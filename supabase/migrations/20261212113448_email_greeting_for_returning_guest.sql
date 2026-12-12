-- A returning guest whose name was purged should not be greeted as 'Former guest'.

CREATE OR REPLACE FUNCTION public.confirmation_email_data(p_reservation_id uuid)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $function$
  SELECT jsonb_build_object(
    'email', p.email,
    'name', COALESCE(NULLIF(p.full_name, 'Former guest'), 'Guest'),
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
