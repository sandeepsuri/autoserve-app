import fs from 'fs';
import path from 'path';

const sql = fs
  .readFileSync(path.join(process.cwd(), 'supabase/migrations/20261211000000_vendor_booking_client_contact.sql'), 'utf8')
  .toLowerCase();

describe('booking_client_contact migration', () => {
  it('is a security definer function with a pinned search_path', () => {
    expect(sql).toContain('create or replace function public.booking_client_contact(p_booking_id uuid)');
    expect(sql).toContain('security definer');
    expect(sql).toContain('set search_path = public');
  });

  it('only returns contact for bookings of a vendor the caller owns', () => {
    expect(sql).toContain('join public.vendors v on v.id = b.vendor_id');
    expect(sql).toContain('v.owner_id = auth.uid()');
    expect(sql).toContain('b.id = p_booking_id');
  });

  it('exposes only email and phone', () => {
    expect(sql).toContain('returns table (email text, phone text)');
    expect(sql).toContain('select p.email, p.phone');
  });

  it('is callable by signed-in users only', () => {
    expect(sql).toContain('revoke all on function public.booking_client_contact(uuid) from public;');
    expect(sql).toContain('revoke all on function public.booking_client_contact(uuid) from anon;');
    expect(sql).toContain('grant execute on function public.booking_client_contact(uuid) to authenticated;');
  });
});
