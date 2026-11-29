-- Jobs created by close_production_day start at sent. Existing producing jobs count as already confirmed.
-- The manager may still receive a factory at any step: a factory that forgets to press a button must not block the day.
alter table production_jobs alter column status set default 'sent';

insert into status_transitions (machine, from_status, to_status) values
  ('production_jobs', 'sent', 'producing'),
  ('production_jobs', 'producing', 'shipping'),
  ('production_jobs', 'shipping', 'received'),
  ('production_jobs', 'sent', 'received')
on conflict do nothing;

create or replace function receive_factories(p_date date, p_factory_ids bigint[]) returns integer language plpgsql as $$
declare
  v_day production_days;
  v_done text;
  v_orders integer;
begin
  select * into v_day from production_days where date = p_date for update;
  if v_day is null or v_day.status <> 'closed' then
    raise exception 'Ngày % chưa gửi đơn cho xưởng', p_date;
  end if;

  select string_agg(f.name, ', ') into v_done from factories f
  where f.id = any (p_factory_ids)
    and not exists (select 1 from production_jobs j where j.date = p_date and j.factory_id = f.id and j.status <> 'received');
  if v_done is not null then
    raise exception 'Không còn hàng chờ nhận ngày %: %', p_date, v_done;
  end if;

  update production_jobs set status = 'received', received_kg = qty_kg
  where date = p_date and factory_id = any (p_factory_ids) and status <> 'received';

  update orders o set status = 'ready'
  where o.production_date = p_date and o.status = 'in_production'
    and not exists (
      select 1 from order_items i
      join production_jobs j on j.date = p_date and j.product_id = i.product_id
      where i.order_id = o.id and j.status <> 'received'
    );
  get diagnostics v_orders = row_count;
  return v_orders;
end $$;

revoke execute on function receive_factories(date, bigint[]) from public, anon, authenticated;

-- One factory moves all its jobs of a day one step (sent -> producing, or producing -> shipping). Returns the jobs moved;
-- 0 means nothing was at p_from, so a double tap changes nothing.
create function advance_factory_jobs(p_factory_id bigint, p_date date, p_from job_status, p_to job_status) returns integer language plpgsql as $$
declare
  v_moved integer;
begin
  if (p_from, p_to) not in (('sent'::job_status, 'producing'::job_status), ('producing'::job_status, 'shipping'::job_status)) then
    raise exception 'Xưởng không được chuyển % sang %', p_from, p_to;
  end if;
  update production_jobs set status = p_to where factory_id = p_factory_id and date = p_date and status = p_from;
  get diagnostics v_moved = row_count;
  return v_moved;
end $$;

revoke execute on function advance_factory_jobs(bigint, date, job_status, job_status) from public, anon, authenticated;
