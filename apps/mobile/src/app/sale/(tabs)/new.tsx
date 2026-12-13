import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Text, TextInput, View } from "react-native";
import { cartLines, type Cart, type CatalogProduct } from "@noodle/core/domain/catalog";
import { HCMC, type Destination } from "@noodle/core/domain/destination";
import { afterDiscount, formatKg, formatVnd } from "@noodle/core/domain/money";
import { priceLines } from "@noodle/core/domain/pricing";
import type { DeliveryOptions } from "@noodle/core/orders";
import type { CustomerLookup } from "@noodle/core/queries/sale";
import { DeliveryDatePicker } from "@/components/sale/DeliveryDatePicker";
import { DestinationFields } from "@/components/sale/DestinationFields";
import { InvoiceFields, draftInvoice, invoiceDraft } from "@/components/sale/InvoiceFields";
import { ProductRow } from "@/components/sale/OrderPicker";
import { Body, Button, Card, Field, Loaded, Muted, Notice, Row, Screen, Title, colors, styles } from "@/components/ui";
import { api, json } from "@/lib/api";
import { useAction } from "@/lib/mutation";

const normalize = (raw: string | undefined) => (raw ?? "").replace(/[\s.-]/g, "");

/** "Mì Trứng" and "mi trung" match: lowercase, accents and đ stripped. */
const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase();

export default function NewStaffOrder() {
  const params = useLocalSearchParams<{ phone?: string }>();
  const [search, setSearch] = useState(normalize(params.phone));
  const [phone, setPhone] = useState(normalize(params.phone));
  // "Tạo đơn" on a customer navigates here with ?phone=, possibly while this tab is already mounted.
  const [seenParam, setSeenParam] = useState(params.phone);
  if (params.phone !== seenParam) {
    setSeenParam(params.phone);
    if (params.phone !== undefined) {
      setSearch(normalize(params.phone));
      setPhone(normalize(params.phone));
    }
  }

  const q = useQuery({ queryKey: ["sale", "order-form", phone], queryFn: () => json(api.sale["order-form"].$get({ query: { phone: phone || undefined } })) });
  const lookup = q.data?.lookup;

  return (
    <Screen testID="sale-new-order">
      <Title>Tạo đơn cho khách</Title>
      <Row>
        <TextInput
          testID="lookup-phone"
          accessibilityLabel="SĐT khách"
          placeholder="SĐT khách"
          placeholderTextColor={colors.mutedForeground}
          keyboardType="phone-pad"
          value={search}
          onChangeText={setSearch}
          onSubmitEditing={() => setPhone(normalize(search))}
          style={[styles.input, { flex: 1 }]}
        />
        <Button label="Tìm khách" variant="outline" testID="lookup-submit" disabled={!search.trim()} onPress={() => setPhone(normalize(search))} />
      </Row>
      {phone && lookup && (
        <Text testID="lookup-note" accessibilityRole="text" style={{ fontSize: 14, color: colors.foreground }}>
          {lookup.found ? `Khách cũ: ${lookup.found.name}` : "Khách mới, nhập thông tin bên dưới."}
          {lookup.ownedByOther && (
            <Text style={{ fontWeight: "600", color: colors.warning }}> Khách thuộc {lookup.ownerName}; đơn vẫn được lưu nhưng tính cho nhân viên đó.</Text>
          )}
        </Text>
      )}
      <Loaded query={q}>{(d) => <OrderForm key={phone} phone={phone} lookup={d.lookup} catalog={d.catalog} delivery={d.delivery} />}</Loaded>
    </Screen>
  );
}

function OrderForm({ phone: initialPhone, lookup, catalog, delivery }: { phone: string; lookup: CustomerLookup; catalog: CatalogProduct[]; delivery: DeliveryOptions }) {
  const found = lookup?.found;
  const blank: Destination = { country: "VN", region: HCMC, district: "", postcode: null, address: "", company: null };
  const defaults = { phone: initialPhone, name: found?.name ?? "", destination: found?.destination ?? blank, invoice: invoiceDraft(found?.invoice), note: "", delivery_date: "", ship_charge: "" };
  const [contact, setContact] = useState(defaults);
  const [cart, setCart] = useState<Cart>({});
  const [query, setQuery] = useState("");
  const [onlyPicked, setOnlyPicked] = useState(false);
  const set = (k: "phone" | "name" | "note" | "ship_charge") => (v: string) => setContact((c) => ({ ...c, [k]: v }));
  const setQty = (packId: number, qty: number) => setCart((c) => ({ ...c, [packId]: Math.max(0, Math.floor(qty) || 0) }));

  const order = priceLines(cartLines(catalog, cart));
  const discountPct = found?.discountPct ?? 0;
  const shipVnd = Math.max(0, Math.floor(Number(contact.ship_charge)) || 0);
  const pickedIds = new Set(order.lines.map((l) => l.product.id));
  const q = fold(query.trim());
  const shown = catalog.filter((p) => (!onlyPicked || pickedIds.has(p.id)) && (!q || fold(p.name).includes(q)));

  // Like the web form after a successful submit: cart cleared, fields back to the looked-up customer.
  const place = useAction(
    () =>
      api.shop["staff-orders"].$post({
        json: {
          ...contact,
          ship_charge: shipVnd,
          invoice: draftInvoice(contact.invoice),
          items: Object.entries(cart)
            .filter(([, qty]) => qty > 0)
            .map(([packId, qty]) => ({ pack_id: Number(packId), pack_qty: qty })),
        },
      }),
    () => {
      setCart({});
      setContact(defaults);
    },
  );

  return (
    <View style={{ gap: 12 }}>
      <Card>
        <Field label="Số điện thoại" testID="order-phone" keyboardType="phone-pad" value={contact.phone} onChangeText={set("phone")} />
        <Field label="Họ tên" testID="order-name" value={contact.name} onChangeText={set("name")} />
        <DestinationFields value={contact.destination} onChange={(destination) => setContact((c) => ({ ...c, destination }))} />
        <InvoiceFields value={contact.invoice} onChange={(invoice) => setContact((c) => ({ ...c, invoice }))} />
      </Card>

      <Text style={styles.label}>Sản phẩm</Text>
      <Row>
        <TextInput
          testID="product-search"
          accessibilityLabel="Tìm sản phẩm"
          placeholder="Tìm sản phẩm…"
          placeholderTextColor={colors.mutedForeground}
          value={query}
          onChangeText={setQuery}
          style={[styles.input, { flex: 1 }]}
        />
        {query ? <Button label="✕" variant="ghost" size="sm" testID="product-search-clear" accessibilityLabel="Xoá tìm kiếm" onPress={() => setQuery("")} /> : null}
      </Row>
      <View accessibilityLabel="Lọc sản phẩm" style={{ flexDirection: "row", gap: 8 }}>
        <Button label={`Tất cả (${catalog.length})`} size="sm" variant={onlyPicked ? "outline" : "default"} testID="filter-all" onPress={() => setOnlyPicked(false)} />
        <Button label={`Đã chọn (${pickedIds.size})`} size="sm" variant={onlyPicked ? "default" : "outline"} testID="filter-picked" onPress={() => setOnlyPicked(true)} />
      </View>
      {shown.length === 0 ? (
        <Muted style={{ textAlign: "center", paddingVertical: 24 }}>{onlyPicked && !q ? "Chưa chọn sản phẩm nào" : "Không tìm thấy sản phẩm"}</Muted>
      ) : (
        shown.map((p) => <ProductRow key={p.id} product={p} cart={cart} setQty={setQty} picked={pickedIds.has(p.id)} />)
      )}

      <DeliveryDatePicker options={delivery} value={contact.delivery_date} onChange={(delivery_date) => setContact((c) => ({ ...c, delivery_date }))} />
      <Field label="Ghi chú" testID="order-note" multiline numberOfLines={2} value={contact.note} onChangeText={set("note")} />
      <Field label="Phí ship thu khách (đ)" testID="order-ship-charge" keyboardType="number-pad" placeholder="0" value={contact.ship_charge} onChangeText={set("ship_charge")} />

      <Card testID="order-summary">
        <Row style={{ justifyContent: "space-between" }}>
          <View>
            <Muted style={{ fontSize: 12 }}>
              {order.lines.length ? `Tạm tính · ${formatKg(order.totalKg)}` : "Tạm tính"}
              {discountPct > 0 ? ` · chiết khấu ${discountPct}%` : ""}
              {shipVnd > 0 ? ` · ship ${formatVnd(shipVnd)}` : ""}
            </Muted>
            <Body testID="order-estimate" style={{ fontSize: 18, fontWeight: "700" }}>
              {formatVnd(afterDiscount(order.total, discountPct) + shipVnd)}
            </Body>
          </View>
          <Button label="Tạo đơn" size="lg" testID="place-order" disabled={order.lines.length === 0} pending={place.pending} onPress={() => place.run()} />
        </Row>
      </Card>
      <Notice result={place.result} />
    </View>
  );
}
