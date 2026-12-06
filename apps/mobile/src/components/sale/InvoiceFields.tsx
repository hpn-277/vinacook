import { Switch, Text, View } from "react-native";
import type { InvoiceInfo } from "@noodle/core/domain/invoice";
import { Field, Muted, colors, styles } from "@/components/ui";

/** The form's invoice: switched off means KHÁCH LẺ; switching off keeps what was typed. */
export type InvoiceDraft = { wanted: boolean; info: InvoiceInfo };

export const invoiceDraft = (i: InvoiceInfo | null | undefined): InvoiceDraft => ({
  wanted: !!i,
  info: i ?? { company: "", taxId: "", address: "", email: "" },
});

export const draftInvoice = (d: InvoiceDraft): InvoiceInfo | null => (d.wanted ? d.info : null);

/** The web InvoiceFields: "Xuất hoá đơn công ty", then the buyer's company, MST, invoice address and email. */
export function InvoiceFields({ value, onChange }: { value: InvoiceDraft; onChange: (d: InvoiceDraft) => void }) {
  const set = (patch: Partial<InvoiceInfo>) => onChange({ ...value, info: { ...value.info, ...patch } });
  return (
    <>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Text style={styles.label}>Xuất hoá đơn công ty</Text>
        <Switch
          testID="order-invoice-toggle"
          accessibilityLabel="Xuất hoá đơn công ty"
          value={value.wanted}
          onValueChange={(wanted) => onChange({ ...value, wanted })}
          trackColor={{ true: colors.primary }}
        />
      </View>
      {value.wanted ? (
        <>
          <Field label="Tên công ty / hộ kinh doanh" testID="order-invoice-company" value={value.info.company} onChangeText={(company) => set({ company })} />
          <Field label="Mã số thuế" testID="order-invoice-tax-id" keyboardType="number-pad" value={value.info.taxId} onChangeText={(taxId) => set({ taxId })} />
          <Field label="Địa chỉ xuất hoá đơn" testID="order-invoice-address" value={value.info.address} onChangeText={(address) => set({ address })} />
          <Field
            label="Email nhận hoá đơn"
            testID="order-invoice-email"
            keyboardType="email-address"
            autoCapitalize="none"
            value={value.info.email}
            onChangeText={(email) => set({ email })}
          />
        </>
      ) : (
        <Muted style={{ fontSize: 12 }}>Không chọn: hoá đơn xuất cho khách lẻ</Muted>
      )}
    </>
  );
}
