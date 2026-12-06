-- NGÀY GIAO HÀNG: the morning the order leaves the HCMC warehouse. Production is the day before (see
-- packages/core/src/domain/delivery-date.ts), so existing orders get production_date + 1.

alter table orders add column delivery_date date;
update orders set delivery_date = production_date + 1;
alter table orders
  alter column delivery_date set not null,
  add constraint orders_delivery_after_production check (delivery_date > production_date);
create index orders_delivery_date_idx on orders (delivery_date);

drop function place_order(text, text, text, jsonb, text, text, text, text, date, order_creator, bigint, bigint, text, text, text, text, text, text);

create function place_order(
  p_phone text, p_name text, p_note text, p_items jsonb,
  p_country text, p_region text, p_district text, p_address text,
  p_production_date date, p_created_by order_creator, p_created_by_staff_id bigint default null, p_claim_sale_id bigint default null,
  p_postcode text default null, p_company text default null,
  p_invoice_company text default null, p_invoice_tax_id text default null, p_invoice_address text default null, p_invoice_email text default null,
  p_delivery_date date default null
) returns jsonb language plpgsql as $$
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
                      invoice_company, invoice_tax_id, invoice_address, invoice_email)
  values (v_customer.id, v_customer.sale_id, p_created_by, p_created_by_staff_id, v_date, v_date + 1,
          p_country, p_region, p_district, p_postcode, p_address, p_company, p_phone, nullif(p_note, ''), 0,
          p_invoice_company, p_invoice_tax_id, p_invoice_address, p_invoice_email)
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
    'sale_id', v_customer.sale_id,
    'claimed_by_other', p_claim_sale_id is not null and v_customer.sale_id is distinct from p_claim_sale_id
  );
end $$;

revoke execute on function place_order(text, text, text, jsonb, text, text, text, text, date, order_creator, bigint, bigint, text, text, text, text, text, text, date) from public, anon, authenticated;
