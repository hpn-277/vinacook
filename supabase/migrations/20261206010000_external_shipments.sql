-- Ship ngoài as a ledger: one external_shipments row per booking, kept after the order moves on, so the fee of a failed
-- attempt still counts when the order is re-dispatched (failed -> ready clears orders.ship_carrier). The admin, manager
-- or the sale credited with the order books it; admin, manager and accountant read the daily/monthly cost.
-- orders.ship_carrier stays as "out with this carrier right now" (orders_check1 and the order lists read it).

alter type staff_role add value if not exists 'accountant';

create type ship_carrier as enum ('xanh_sm', 'ahamove', 'grab', 'lalamove', 'other');
create type ship_status as enum ('booked', 'delivered', 'failed');
create type ship_fail_reason as enum ('customer_refused', 'address_not_found', 'other');

create table external_shipments (
  id bigint generated always as identity primary key,
  order_id bigint not null references orders (id),
  carrier ship_carrier not null,
  carrier_other text check (char_length(carrier_other) between 1 and 100),
  fee integer not null check (fee >= 0),
  shipper_name text check (char_length(shipper_name) between 1 and 100),
  shipper_phone text check (char_length(shipper_phone) between 1 and 20),
  note text check (char_length(note) between 1 and 500),
  booking_photo_path text not null,
  -- Null only for bookings made before this table existed.
  booked_by bigint references staff (id),
  booked_at timestamptz not null default now(),
  status ship_status not null default 'booked',
  fail_reason ship_fail_reason,
  fail_note text check (char_length(fail_note) between 1 and 500),
  resolved_by bigint references staff (id),
  resolved_at timestamptz,
  check ((carrier = 'other') = (carrier_other is not null)),
  check ((status = 'booked') = (resolved_at is null)),
  check ((status = 'failed') = (fail_reason is not null)),
  check (fail_reason is distinct from 'other' or fail_note is not null),
  check (status = 'failed' or fail_note is null)
);

create unique index external_shipments_one_open on external_shipments (order_id) where status = 'booked';
create index external_shipments_booked_at on external_shipments (booked_at);

insert into external_shipments (order_id, carrier, carrier_other, fee, note, booking_photo_path, booked_at, status, fail_reason, fail_note, resolved_at)
select o.id,
       c.carrier,
       case when c.carrier = 'other' then o.ship_carrier end,
       coalesce(o.ship_fee, 0),
       nullif(trim(o.ship_note), ''),
       o.ship_booking_photo_path,
       coalesce(o.departed_at, o.created_at),
       s.status,
       case when s.status = 'failed' then 'other'::ship_fail_reason end,
       case when s.status = 'failed' then coalesce(nullif(trim(o.fail_reason), ''), '—') end,
       case when s.status <> 'booked' then coalesce(o.delivered_at, o.departed_at, now()) end
from orders o
cross join lateral (
  select case lower(regexp_replace(o.ship_carrier, '\s', '', 'g'))
    when 'xanhsm' then 'xanh_sm' when 'ahamove' then 'ahamove' when 'grab' then 'grab' when 'lalamove' then 'lalamove' else 'other'
  end::ship_carrier as carrier
) c
cross join lateral (
  select case o.status when 'delivered' then 'delivered' when 'out_for_delivery' then 'booked' else 'failed' end::ship_status as status
) s
where o.ship_carrier is not null and o.ship_booking_photo_path is not null;

-- orders.ship_fee, ship_note and ship_booking_photo_path are no longer written; drop them once no running build reads them.

/** Raises unless p_staff_id may run ship ngoài on the order: admin, manager, or the sale the order is credited to. */
create or replace function check_ship_access(p_order_id bigint, p_staff_id bigint) returns void language plpgsql as $$
declare
  v_role text;
begin
  select role::text into v_role from staff where id = p_staff_id and active;
  if v_role = 'sale' then
    if not exists (select 1 from orders where id = p_order_id and sale_id = p_staff_id) then
      raise exception 'Không tìm thấy hoặc bạn không có quyền';
    end if;
  elsif v_role is null or v_role not in ('admin', 'manager') then
    raise exception 'Chỉ quản trị, quản lý hoặc NVKD được đặt ship ngoài';
  end if;
end $$;

create or replace function book_external_shipment(
  p_order_id bigint,
  p_staff_id bigint,
  p_carrier ship_carrier,
  p_carrier_label text,
  p_fee integer,
  p_photo_path text,
  p_carrier_other text default null,
  p_shipper_name text default null,
  p_shipper_phone text default null,
  p_note text default null
) returns bigint language plpgsql as $$
declare
  v_id bigint;
begin
  perform check_ship_access(p_order_id, p_staff_id);
  update orders
  set status = 'out_for_delivery', ship_carrier = p_carrier_label, departed_at = now(), returned_by = null, return_reason = null, fail_reason = null
  where id = p_order_id and status = 'ready' and driver_id is null;
  if not found then
    raise exception 'Chỉ đặt ship ngoài cho đơn Đã nhận hàng chưa giao tài xế';
  end if;
  insert into external_shipments (order_id, carrier, carrier_other, fee, shipper_name, shipper_phone, note, booking_photo_path, booked_by)
  values (p_order_id, p_carrier, p_carrier_other, p_fee, p_shipper_name, p_shipper_phone, p_note, p_photo_path, p_staff_id)
  returning id into v_id;
  return v_id;
end $$;

/** Closes the order's open booking: delivered (with the delivery photo) or failed (reason, and a note for 'other'). */
create or replace function finish_external_shipment(
  p_order_id bigint,
  p_staff_id bigint,
  p_outcome ship_status,
  p_photo_path text default null,
  p_fail_reason ship_fail_reason default null,
  p_fail_note text default null,
  p_fail_text text default null
) returns void language plpgsql as $$
begin
  perform check_ship_access(p_order_id, p_staff_id);
  if p_outcome = 'booked' then
    raise exception 'Kết quả giao không hợp lệ';
  end if;
  update external_shipments
  set status = p_outcome, resolved_by = p_staff_id, resolved_at = now(),
      fail_reason = case when p_outcome = 'failed' then p_fail_reason end,
      fail_note = case when p_outcome = 'failed' then p_fail_note end
  where order_id = p_order_id and status = 'booked';
  if not found then
    raise exception 'Đơn này không có ship ngoài đang giao';
  end if;
  update orders
  set status = p_outcome::text::order_status,
      delivered_at = case when p_outcome = 'delivered' then now() end,
      delivery_photo_path = case when p_outcome = 'delivered' then p_photo_path end,
      fail_reason = case when p_outcome = 'failed' then p_fail_text end
  where id = p_order_id and status = 'out_for_delivery';
  if not found then
    raise exception 'Trạng thái vừa thay đổi, vui lòng tải lại trang';
  end if;
end $$;

revoke execute on function check_ship_access(bigint, bigint) from public, anon, authenticated;
revoke execute on function book_external_shipment(bigint, bigint, ship_carrier, text, integer, text, text, text, text, text) from public, anon, authenticated;
revoke execute on function finish_external_shipment(bigint, bigint, ship_status, text, ship_fail_reason, text, text) from public, anon, authenticated;
