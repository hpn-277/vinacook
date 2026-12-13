-- Orders no longer roll to the next production day once today's was sent to the factories. Before the cutoff an
-- order still counts for today (delivered tomorrow); after it, for tomorrow. Late orders on a sent day stay "placed"
-- until the manager sends them as an extra batch: close_production_day now accepts a closed day that has new orders.

CREATE OR REPLACE FUNCTION public.place_order(p_phone text, p_name text, p_note text, p_items jsonb, p_country text, p_region text, p_district text, p_address text, p_production_date date, p_created_by order_creator, p_created_by_staff_id bigint DEFAULT NULL::bigint, p_claim_sale_id bigint DEFAULT NULL::bigint, p_postcode text DEFAULT NULL::text, p_company text DEFAULT NULL::text, p_invoice_company text DEFAULT NULL::text, p_invoice_tax_id text DEFAULT NULL::text, p_invoice_address text DEFAULT NULL::text, p_invoice_email text DEFAULT NULL::text, p_delivery_date date DEFAULT NULL::date, p_ship_charge integer DEFAULT 0)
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

  -- An order belongs to the production day it was placed for (cutoff decides), even if that day was already sent to
  -- the factories: the manager sends the late orders as an extra batch ("Gửi bổ sung").
  if p_delivery_date is not null then
    v_date := p_delivery_date - 1;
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

create or replace function close_production_day(p_date date) returns void language plpgsql as $$
declare
  v_day production_days;
  v_inactive text;
  v_pending int;
begin
  insert into production_days (date) values (p_date) on conflict do nothing;
  select * into v_day from production_days where date = p_date for update;
  select count(*) into v_pending from orders where production_date = p_date and status = 'pending_review';
  if v_pending > 0 then
    raise exception 'Còn % đơn chưa duyệt ngày %; duyệt hoặc đánh dấu không hợp lệ trước khi gửi xưởng', v_pending, p_date;
  end if;
  if not exists (select 1 from orders where production_date = p_date and status = 'placed') then
    if v_day.status = 'closed' then
      raise exception 'Đơn ngày % đã gửi hết cho xưởng', p_date;
    end if;
    raise exception 'Không có đơn nào cho ngày %', p_date;
  end if;
  select string_agg(distinct p.name || ' (' || f.name || ')', ', ') into v_inactive
  from order_items oi
  join orders o on o.id = oi.order_id
  join products p on p.id = oi.product_id
  join factories f on f.id = p.factory_id
  where o.production_date = p_date and o.status = 'placed' and not f.active;
  if v_inactive is not null then
    raise exception 'Xưởng ngừng hoạt động: %. Đổi xưởng cho sản phẩm ở trang Sản phẩm', v_inactive;
  end if;
  -- On a day already sent these are new rows: the factory accepts the extra batch like the first one.
  insert into production_jobs (date, product_id, factory_id, qty_kg)
  select p_date, oi.product_id, p.factory_id, sum(oi.qty_kg)
  from order_items oi
  join orders o on o.id = oi.order_id
  join products p on p.id = oi.product_id
  where o.production_date = p_date and o.status = 'placed'
  group by oi.product_id, p.factory_id;
  update orders set status = 'in_production' where production_date = p_date and status = 'placed';
  if v_day.status <> 'closed' then
    update production_days set status = 'closed', closed_at = now() where date = p_date;
  end if;
end $$;

revoke execute on function close_production_day(date) from public, anon, authenticated;
