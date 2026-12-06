-- Who cancelled an order and when. A customer (phone + order code) or the order's sale may cancel it themselves while it
-- is pending_review or placed, i.e. before the company sends it to the factory (domain/status.ts SELF_CANCELLABLE).
-- Orders cancelled before this migration keep all three null.

alter table orders
  add column cancelled_by order_creator,
  add column cancelled_by_staff_id bigint references staff(id),
  add column cancelled_at timestamptz,
  add constraint orders_cancel_record check (status = 'cancelled' or num_nulls(cancelled_by, cancelled_by_staff_id, cancelled_at) = 3);

-- Restoring ("Khôi phục") clears the record, so the check holds without every caller remembering it.
create function stamp_cancel_record() returns trigger language plpgsql as $$
begin
  if new.status = 'cancelled' and old.status <> 'cancelled' then
    new.cancelled_at := now();
  elsif old.status = 'cancelled' and new.status <> 'cancelled' then
    new.cancelled_by := null;
    new.cancelled_by_staff_id := null;
    new.cancelled_at := null;
  end if;
  return new;
end $$;

create trigger orders_cancel_record before update of status on orders
for each row execute function stamp_cancel_record();
