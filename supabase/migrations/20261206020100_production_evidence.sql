-- Evidence for a production run (one factory's jobs of one production date):
--   * shipping ("Xưởng đã giao") needs the factory's delivery photo (factory_deliveries);
--   * completed ("Hoàn tất") needs at least one purchase invoice linked to the run (purchase_invoices).
-- purchase_invoices is the one table of input invoices; a row without a run is an invoice from any other supplier.

create table factory_deliveries (
  date date not null,
  factory_id bigint not null references factories (id),
  photo_path text not null,
  delivered_by bigint not null references staff (id),
  created_at timestamptz not null default now(),
  primary key (date, factory_id)
);
alter table factory_deliveries enable row level security;

-- Photo or PDF is the file's format (content_type); kind is what the paper is. A bảng kê 02 can be a photo or a PDF.
create type purchase_invoice_kind as enum ('invoice', 'bang_ke_02');

create table purchase_invoices (
  id bigint generated always as identity primary key,
  kind purchase_invoice_kind not null,
  file_path text not null unique,
  content_type text not null check (content_type in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
  factory_id bigint references factories (id),
  production_date date,
  supplier_name text check (char_length(supplier_name) between 1 and 200),
  amount bigint check (amount > 0),
  invoice_date date not null default (now() at time zone 'Asia/Ho_Chi_Minh')::date,
  note text check (char_length(note) between 1 and 1000),
  uploaded_by bigint not null references staff (id),
  created_at timestamptz not null default now(),
  constraint purchase_invoices_run_has_factory check (production_date is null or factory_id is not null)
);
create index purchase_invoices_run on purchase_invoices (factory_id, production_date);
alter table purchase_invoices enable row level security;

insert into status_transitions (machine, from_status, to_status) values ('production_jobs', 'received', 'completed')
on conflict do nothing;

-- A completed job keeps the kg the company received.
alter table production_jobs drop constraint production_jobs_check;
alter table production_jobs add constraint production_jobs_received_kg_set
  check ((status in ('received', 'completed')) = (received_kg is not null));

create function guard_job_evidence() returns trigger language plpgsql as $$
begin
  if new.status = 'shipping' and old.status <> 'shipping'
     and not exists (select 1 from factory_deliveries d where d.date = new.date and d.factory_id = new.factory_id) then
    raise exception 'Cần ảnh giao hàng trước khi báo đã giao';
  end if;
  if new.status = 'completed' and old.status <> 'completed'
     and not exists (select 1 from purchase_invoices i where i.factory_id = new.factory_id and i.production_date = new.date) then
    raise exception 'Cần hoá đơn đầu vào hoặc bảng kê 02 để hoàn tất lô sản xuất';
  end if;
  return new;
end $$;

create trigger jobs_evidence_guard before update of status on production_jobs
for each row execute function guard_job_evidence();

-- A completed run keeps at least one invoice: upload the replacement before deleting the wrong one.
create function guard_invoice_delete() returns trigger language plpgsql as $$
begin
  if old.production_date is not null
     and exists (select 1 from production_jobs j where j.factory_id = old.factory_id and j.date = old.production_date and j.status = 'completed')
     and not exists (select 1 from purchase_invoices i where i.factory_id = old.factory_id and i.production_date = old.production_date and i.id <> old.id) then
    raise exception 'Lô sản xuất đã hoàn tất cần ít nhất 1 hoá đơn; tải hoá đơn khác lên trước khi xoá';
  end if;
  return old;
end $$;

create trigger purchase_invoices_delete_guard before delete on purchase_invoices
for each row execute function guard_invoice_delete();

-- "ĐÃ GIAO": records the run's delivery photo and moves its producing jobs to shipping, atomically.
-- Returns the jobs moved; 0 means nothing was producing (a double tap), and then nothing is recorded.
create function mark_factory_delivered(p_factory_id bigint, p_date date, p_photo_path text, p_staff_id bigint) returns integer language plpgsql as $$
declare
  v_moved integer;
begin
  if not exists (select 1 from production_jobs where factory_id = p_factory_id and date = p_date and status = 'producing') then
    return 0;
  end if;
  insert into factory_deliveries (date, factory_id, photo_path, delivered_by)
  values (p_date, p_factory_id, p_photo_path, p_staff_id)
  on conflict (date, factory_id) do update set photo_path = excluded.photo_path, delivered_by = excluded.delivered_by, created_at = now();
  update production_jobs set status = 'shipping' where factory_id = p_factory_id and date = p_date and status = 'producing';
  get diagnostics v_moved = row_count;
  return v_moved;
end $$;

-- Received runs that have an invoice become completed. Called after an invoice upload and after receiving goods,
-- whichever comes last. Returns the jobs completed.
create function complete_production_runs(p_date date, p_factory_ids bigint[]) returns integer language plpgsql as $$
declare
  v_done integer;
begin
  update production_jobs j set status = 'completed'
  where j.date = p_date and j.factory_id = any (p_factory_ids) and j.status = 'received'
    and exists (select 1 from purchase_invoices i where i.factory_id = j.factory_id and i.production_date = j.date);
  get diagnostics v_done = row_count;
  return v_done;
end $$;

-- Same as before, with completed counting as received, and a run whose invoice came first completing on receipt.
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
    and not exists (
      select 1 from production_jobs j where j.date = p_date and j.factory_id = f.id and j.status not in ('received', 'completed')
    );
  if v_done is not null then
    raise exception 'Không còn hàng chờ nhận ngày %: %', p_date, v_done;
  end if;

  update production_jobs set status = 'received', received_kg = qty_kg
  where date = p_date and factory_id = any (p_factory_ids) and status not in ('received', 'completed');

  update orders o set status = 'ready'
  where o.production_date = p_date and o.status = 'in_production'
    and not exists (
      select 1 from order_items i
      join production_jobs j on j.date = p_date and j.product_id = i.product_id
      where i.order_id = o.id and j.status not in ('received', 'completed')
    );
  get diagnostics v_orders = row_count;

  perform complete_production_runs(p_date, p_factory_ids);
  return v_orders;
end $$;

revoke execute on function mark_factory_delivered(bigint, date, text, bigint) from public, anon, authenticated;
revoke execute on function complete_production_runs(date, bigint[]) from public, anon, authenticated;
revoke execute on function receive_factories(date, bigint[]) from public, anon, authenticated;
