import { View } from "react-native";
import { ConfirmButton, Notice } from "@/components/ui";
import { api } from "@/lib/api";
import { useAction } from "@/lib/mutation";

/** "Huỷ đơn" for the sale's own order while it is not yet sent to the factory (the API enforces both). */
export function CancelOrder({ code }: { code: string }) {
  const cancel = useAction(() => api.sale.orders[":code"].cancel.$post({ param: { code } }));
  return (
    <View style={{ gap: 6 }}>
      <ConfirmButton label="Huỷ đơn" variant="destructive" size="sm" testID="sale-cancel" confirm={`Huỷ đơn ${code}?`} pending={cancel.pending} onPress={() => cancel.run()} />
      <Notice result={cancel.result} />
    </View>
  );
}
