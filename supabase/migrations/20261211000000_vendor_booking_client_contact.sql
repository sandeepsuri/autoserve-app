-- Vendor booking detail: client contact lookup.
-- Apply after add_vendor_bookings_rpc.sql and security_harden_bookings_and_profiles.sql.
-- Idempotent; safe to re-run.
--
-- Vendors cannot read client `profiles` rows (RLS: own row only, and the
-- email/phone columns are PII). This SECURITY DEFINER function returns ONLY
-- the email and phone of the client on ONE booking, and only when the caller
-- owns the vendor that booking belongs to. It returns no rows otherwise
-- (unknown booking, another vendor's booking, guest bookings with no client).

create or replace function public.booking_client_contact(p_booking_id uuid)
returns table (email text, phone text)
language sql
stable
security definer
set search_path = public
as $$
  select p.email, p.phone
  from public.bookings b
  join public.vendors v on v.id = b.vendor_id
  join public.profiles p on p.id = b.client_id
  where b.id = p_booking_id
    and v.owner_id = auth.uid();
$$;

revoke all on function public.booking_client_contact(uuid) from public;
revoke all on function public.booking_client_contact(uuid) from anon;
grant execute on function public.booking_client_contact(uuid) to authenticated;
