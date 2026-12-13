import { useState } from "react";
import { Image, Modal, Pressable, View } from "react-native";
import { api, filePart, upload } from "@/lib/api";
import { useAction } from "@/lib/mutation";
import { pickPhoto } from "@/lib/photo";
import { Body, Button, colors, Heading, Muted, Notice } from "@/components/ui";

export function CompleteDelivery({ orderId, code, collect }: { orderId: number; code: string; collect: string }) {
  const [open, setOpen] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const action = useAction(
    async () => {
      const fd = new FormData();
      fd.append("order_id", String(orderId));
      if (!photo) throw new Error("Chụp ảnh giao hàng trước khi hoàn thành");
      fd.append("photo", filePart(photo, `${code}.jpg`));
      return upload(api.driver.orders[":id"].complete.$url({ param: { id: String(orderId) } }), "POST", fd);
    },
    () => setOpen(false),
  );

  async function pick(source: "camera" | "library") {
    setPhotoError(null);
    try {
      const uri = await pickPhoto(source);
      if (uri) setPhoto(uri);
    } catch {
      setPhoto(null);
      setPhotoError("Không đọc được ảnh, hãy chụp lại");
    }
  }

  return (
    <>
      <Button size="lg" label="HOÀN THÀNH GIAO HÀNG" testID={`complete-${code}`} onPress={() => setOpen(true)} />
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", padding: 16 }}>
          <View testID={`complete-dialog-${code}`} style={{ backgroundColor: colors.card, borderRadius: 12, padding: 16, gap: 12 }}>
            <Heading>Hoàn thành đơn {code}</Heading>
            <Muted>{collect}</Muted>
            <Pressable
              testID={`photo-${code}`}
              accessibilityRole="button"
              accessibilityLabel="Ảnh bằng chứng giao hàng"
              onPress={() => pick("camera")}
              style={{ minHeight: 160, borderWidth: 1, borderStyle: "dashed", borderColor: colors.border, borderRadius: 10, backgroundColor: colors.muted, alignItems: "center", justifyContent: "center", padding: 12, overflow: "hidden" }}
            >
              {photo ? (
                <Image source={{ uri: photo }} accessibilityLabel="Ảnh bằng chứng giao hàng" style={{ width: "100%", height: 240 }} resizeMode="contain" />
              ) : (
                <Body style={{ textAlign: "center", color: colors.mutedForeground }}>Chụp phiếu ký nhận hoặc ảnh hàng tại điểm nhận (bắt buộc)</Body>
              )}
            </Pressable>
            {photo && <Muted style={{ textAlign: "center" }}>Bấm vào ảnh để chụp lại</Muted>}
            <Button variant="ghost" size="sm" label="Chọn ảnh từ thư viện" testID={`photo-library-${code}`} onPress={() => pick("library")} />
            {photoError ? <Notice result={{ ok: false, text: photoError }} /> : <Notice result={action.result} />}
            <View style={{ flexDirection: "row", gap: 8, justifyContent: "flex-end" }}>
              <Button variant="outline" label="Quay lại" testID={`complete-cancel-${code}`} onPress={() => setOpen(false)} />
              <Button label="Xác nhận đã giao" testID={`complete-confirm-${code}`} pending={action.pending} disabled={!photo} onPress={() => action.run()} />
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}
