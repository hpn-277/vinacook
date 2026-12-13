-- Chiết khấu: a percentage the manager, accountant or admin gives a customer (ưu đãi, NPP, lâu năm), copied onto each new
-- order. orders.total stays the goods value after the discount, so revenue and commission keep reading it.
-- Phí ship thu khách: what the customer pays for delivery on top; never discounted, never revenue or commission.
alter table customers add column discount_pct smallint not null default 0 check (discount_pct in (0, 5, 10, 15, 20));
alter table orders
  add column discount_pct smallint not null default 0 check (discount_pct in (0, 5, 10, 15, 20)),
  add column ship_charge integer not null default 0 check (ship_charge between 0 and 100000000);

create or replace function public.recompute_order_total(p_order_id bigint) returns void language sql as $$
  update orders o
  set total = round((select coalesce(sum(line_total), 0) from order_items where order_id = p_order_id) * (100 - o.discount_pct) / 100.0)
  where o.id = p_order_id;
$$;

drop function public.place_order(text, text, text, jsonb, text, text, text, text, date, order_creator, bigint, bigint, text, text, text, text, text, text, date);
create function public.place_order(p_phone text, p_name text, p_note text, p_items jsonb, p_country text, p_region text, p_district text, p_address text, p_production_date date, p_created_by order_creator, p_created_by_staff_id bigint DEFAULT NULL::bigint, p_claim_sale_id bigint DEFAULT NULL::bigint, p_postcode text DEFAULT NULL::text, p_company text DEFAULT NULL::text, p_invoice_company text DEFAULT NULL::text, p_invoice_tax_id text DEFAULT NULL::text, p_invoice_address text DEFAULT NULL::text, p_invoice_email text DEFAULT NULL::text, p_delivery_date date DEFAULT NULL::date, p_ship_charge integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
declare
  v_date date := p_production_date;
  v_customer customers;
  v_order orders;
  v_wanted int;
  v_inserted int;
begin
  create temp table items on commit drop as
  select * from jsonb_to_recordset(p_items) as i(
    pack_id bigint, pack_qty numeric, kg_per_unit numeric, price_per_kg integer, line_total bigint
  ) where i.pack_qty > 0;
  select count(*) into v_wanted from items;
  if v_wanted = 0 then
    raise exception 'Đơn hàng chưa có sản phẩm';
  end if;
  if exists (
    select 1 from items i
    left join product_packs pk on pk.id = i.pack_id
    left join products p on p.id = pk.product_id
    where not coalesce(pk.active and p.active, false)
  ) then
    raise exception 'Có sản phẩm không còn bán';
  end if;

  -- A date the customer picked is kept or refused; only the default rolls past a production day already sent.
  if p_delivery_date is not null then
    v_date := p_delivery_date - 1;
    if exists (select 1 from production_days d where d.date = v_date and d.status = 'closed') then
      raise exception 'Hàng giao ngày % đã gửi xưởng sản xuất; chọn ngày giao sau', to_char(p_delivery_date, 'DD/MM/YYYY');
    end if;
  else
    while exists (select 1 from production_days d where d.date = v_date and d.status = 'closed') loop
      v_date := v_date + 1;
    end loop;
  end if;

  insert into customers as c (phone, name, default_address, default_district, default_country, default_region, default_postcode, company, sale_id,
                              default_invoice_company, default_invoice_tax_id, default_invoice_address, default_invoice_email)
  values (p_phone, p_name, p_address, p_district, p_country, p_region, p_postcode, p_company, p_claim_sale_id,
          p_invoice_company, p_invoice_tax_id, p_invoice_address, p_invoice_email)
  on conflict (phone) do update set
    name = excluded.name,
    default_address = excluded.default_address,
    default_district = excluded.default_district,
    default_country = excluded.default_country,
    default_region = excluded.default_region,
    default_postcode = excluded.default_postcode,
    company = excluded.company,
    sale_id = coalesce(c.sale_id, excluded.sale_id),
    -- A KHÁCH LẺ order keeps the remembered invoice.
    default_invoice_company = coalesce(excluded.default_invoice_company, c.default_invoice_company),
    default_invoice_tax_id = coalesce(excluded.default_invoice_tax_id, c.default_invoice_tax_id),
    default_invoice_address = coalesce(excluded.default_invoice_address, c.default_invoice_address),
    default_invoice_email = coalesce(excluded.default_invoice_email, c.default_invoice_email)
  returning * into v_customer;

  insert into orders (customer_id, sale_id, created_by, created_by_staff_id, production_date, delivery_date,
                      country, region, district, postcode, address, company, phone, note, total,
                      invoice_company, invoice_tax_id, invoice_address, invoice_email, discount_pct, ship_charge)
  values (v_customer.id, v_customer.sale_id, p_created_by, p_created_by_staff_id, v_date, v_date + 1,
          p_country, p_region, p_district, p_postcode, p_address, p_company, p_phone, nullif(p_note, ''), 0,
          p_invoice_company, p_invoice_tax_id, p_invoice_address, p_invoice_email, v_customer.discount_pct, coalesce(p_ship_charge, 0))
  returning * into v_order;

  insert into order_items (order_id, product_id, pack_id, pack_name, kg_per_unit, pack_qty, price_per_kg, line_total)
  select v_order.id, pk.product_id, pk.id, pk.name, pk.kg_per_unit, i.pack_qty, i.price_per_kg, i.line_total
  from items i
  join product_packs pk on pk.id = i.pack_id and pk.kg_per_unit = i.kg_per_unit and pk.price_per_kg = i.price_per_kg;
  get diagnostics v_inserted = row_count;
  if v_inserted <> v_wanted then
    raise exception 'Giá hoặc quy cách vừa thay đổi, vui lòng tải lại trang và đặt lại';
  end if;

  perform recompute_order_total(v_order.id);
  select * into v_order from orders where id = v_order.id;

  return jsonb_build_object(
    'order_id', v_order.id,
    'code', v_order.code,
    'production_date', v_date,
    'delivery_date', v_date + 1,
    'total', v_order.total,
    'discount_pct', v_order.discount_pct,
    'ship_charge', v_order.ship_charge,
    'sale_id', v_customer.sale_id,
    'claimed_by_other', p_claim_sale_id is not null and v_customer.sale_id is distinct from p_claim_sale_id
  );
end $function$;
revoke execute on function public.place_order from public, anon, authenticated;
grant execute on function public.place_order to service_role;

-- Gạch nợ is the admin's alone now; the amount recorded is what was collected, ship charge included.
create or replace function public.set_payment(p_order_ids bigint[], p_paid boolean, p_staff_id bigint, p_note text) returns integer
language plpgsql as $$
declare
  v_to payment_status := case when p_paid then 'paid' else 'unpaid' end;
  v_note text := nullif(trim(p_note), '');
  v_changed integer;
begin
  if not exists (select 1 from staff where id = p_staff_id and active and role = 'admin') then
    raise exception 'Chỉ quản trị được xác nhận đã thu tiền';
  end if;
  if not p_paid and v_note is null then
    raise exception 'Nhập lý do bỏ đánh dấu đã thu';
  end if;

  perform set_config('app.set_payment', 'on', true);
  with changed as (
    update orders
    set payment_status = v_to,
        paid_at = case when p_paid then now() end,
        paid_by = case when p_paid then p_staff_id end
    where id = any (p_order_ids) and status <> 'cancelled' and payment_status <> v_to
    returning id, total + ship_charge as amount
  )
  insert into payment_events (order_id, staff_id, action, amount, note)
  select id, p_staff_id, v_to::text::payment_action, amount, v_note from changed;
  get diagnostics v_changed = row_count;
  perform set_config('app.set_payment', 'off', true);
  return v_changed;
end $$;
revoke execute on function public.set_payment(bigint[], boolean, bigint, text) from public, anon, authenticated;
