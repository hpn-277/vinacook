import { ScrollView, Text, View } from "react-native";
import { addDays, type IsoDate } from "@noodle/core/domain/time";
import type { DeliveryOptions } from "@noodle/core/orders";
import { Button, Muted, styles } from "@/components/ui";

const WEEKDAY = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
const chipLabel = (d: IsoDate) => `${WEEKDAY[new Date(`${d}T00:00:00Z`).getUTCDay()]} ${d.slice(8, 10)}/${d.slice(5, 7)}`;

/** "Ngày giao": "" keeps the default (next morning); otherwise one of the window's dates. No native date picker in the app, so chips. */
export function DeliveryDatePicker({ options, value, onChange }: { options: DeliveryOptions; value: string; onChange: (v: string) => void }) {
  const dates: IsoDate[] = [];
  for (let d = options.min; d <= options.max; d = addDays(d, 1)) dates.push(d);
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.label}>Ngày giao (không bắt buộc)</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }} testID="delivery-date">
        <Button label="Mặc định" size="sm" variant={value ? "outline" : "default"} testID="delivery-default" onPress={() => onChange("")} />
        {dates.map((d) => (
          <Button key={d} label={chipLabel(d)} size="sm" variant={value === d ? "default" : "outline"} testID={`delivery-${d}`} onPress={() => onChange(d)} />
        ))}
      </ScrollView>
      <Muted style={{ fontSize: 12 }}>{options.hint}. Hàng rời kho HCM sáng ngày giao.</Muted>
    </View>
  );
}
