-- Restrict anonymous waybill uploads to bookings awaiting customer shipment
create or replace function private.can_upload_shipment_waybill(p_name text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select case
    when p_name ~ '^waybills/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$'
    then exists (
      select 1 from public.bookings b
      where b.id=split_part(p_name,'/',2)::uuid
        and b.status in ('confirmed','awaiting_customer_shipment')
        and b.inbound_waybill_path is null
    )
    else false
  end;
$$;
revoke all on function private.can_upload_shipment_waybill(text) from public;
grant execute on function private.can_upload_shipment_waybill(text) to anon,authenticated;
drop policy if exists "Customers upload shipment waybills" on storage.objects;
create policy "Customers upload shipment waybills" on storage.objects for insert to anon,authenticated
with check(bucket_id='shipment-waybills' and (select private.can_upload_shipment_waybill(name)));
