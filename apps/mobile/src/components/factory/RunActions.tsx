import { useState, type ReactNode } from "react";
import { Image, Modal, Pressable, View } from "react-native";
import { PURCHASE_INVOICE_KIND_LABEL, PURCHASE_INVOICE_KINDS, type PurchaseInvoiceKind } from "@noodle/core/domain/purchase-invoice";
import { FACTORY_JOB_STEP } from "@noodle/core/domain/status";
import { Body, Button, colors, Field, Heading, Muted, Notice, Row } from "@/components/ui";
import { api, filePart, upload } from "@/lib/api";
import { useAction } from "@/lib/mutation";
import { pickPhoto } from "@/lib/photo";

type Action = ReturnType<typeof useAction<void>>;

/** A modal around a photo picker: the photo is sent by `action`; the server refuses a missing one. */
function PhotoModal(props: {
  open: boolean;
  onClose: () => void;
  title: string;
  hint: string;
  photo: string | null;
  setPhoto: (uri: string | null) => void;
  action: Action;
  confirmLabel: string;
  testID: string;
  children?: ReactNode;
}) {
  const [photoError, setPhotoError] = useState<string | null>(null);
  async function pick(source: "camera" | "library") {
    setPhotoError(null);
    try {
      const uri = await pickPhoto(source);
      if (uri) props.setPhoto(uri);
    } catch {
      props.setPhoto(null);
      setPhotoError("Không đọc được ảnh, hãy chụp lại");
    }
  }
  return (
    <Modal visible={props.open} transparent animationType="fade" onRequestClose={props.onClose}>
      <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", padding: 16 }}>
        <View testID={props.testID} style={{ backgroundColor: colors.card, borderRadius: 12, padding: 16, gap: 12 }}>
          <Heading>{props.title}</Heading>
          {props.children}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={props.hint}
            onPress={() => pick("camera")}
            style={{ minHeight: 140, borderWidth: 1, borderStyle: "dashed", borderColor: colors.border, borderRadius: 10, backgroundColor: colors.muted, alignItems: "center", justifyContent: "center", padding: 12, overflow: "hidden" }}
          >
            {props.photo ? (
              <Image source={{ uri: props.photo }} accessibilityLabel={props.hint} style={{ width: "100%", height: 220 }} resizeMode="contain" />
            ) : (
              <Body style={{ textAlign: "center", color: colors.mutedForeground }}>{props.hint}</Body>
            )}
          </Pressable>
          <Button variant="ghost" size="sm" label="Chọn ảnh từ thư viện" onPress={() => pick("library")} />
          {photoError ? <Notice result={{ ok: false, text: photoError }} /> : <Notice result={props.action.result} />}
          <View style={{ flexDirection: "row", gap: 8, justifyContent: "flex-end" }}>
            <Button variant="outline" label="Quay lại" onPress={props.onClose} />
            <Button label={props.confirmLabel} testID={`${props.testID}-confirm`} pending={props.action.pending} onPress={() => props.action.run()} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

/** "ĐÃ GIAO" with the required photo of the delivered goods. */
export function DeliverButton({ date }: { date: string }) {
  const [open, setOpen] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  const action = useAction(
    () => {
      const fd = new FormData();
      if (photo) fd.append("photo", filePart(photo, `giao-${date}.jpg`));
      return upload(api.factory.days[":date"].deliver.$url({ param: { date } }), "POST", fd);
    },
    () => setOpen(false),
  );
  return (
    <>
      <Button size="lg" label={FACTORY_JOB_STEP.producing.label} testID={`factory-deliver-${date}`} onPress={() => setOpen(true)} />
      <PhotoModal
        open={open}
        onClose={() => setOpen(false)}
        title={`Đã giao hàng ngày ${date}`}
        hint="Chụp ảnh hàng đã giao (bắt buộc)"
        photo={photo}
        setPhoto={setPhoto}
        action={action}
        confirmLabel="Xác nhận đã giao"
        testID={`deliver-dialog-${date}`}
      />
    </>
  );
}

/** A photo of the hoá đơn đầu vào or bảng kê 02 for one run. PDFs are uploaded from the web. */
export function InvoiceUpload({ date }: { date: string }) {
  const [open, setOpen] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  const [kind, setKind] = useState<PurchaseInvoiceKind>("invoice");
  const [amount, setAmount] = useState("");
  const action = useAction(
    () => {
      const fd = new FormData();
      fd.append("production_date", date);
      fd.append("kind", kind);
      fd.append("amount", amount);
      if (photo) fd.append("file", filePart(photo, `hoa-don-${date}.jpg`));
      return upload(api.invoices.$url(), "POST", fd);
    },
    () => {
      setOpen(false);
      setPhoto(null);
    },
  );
  return (
    <>
      <Button variant="outline" label="Tải hoá đơn đầu vào" testID={`invoice-upload-${date}`} onPress={() => setOpen(true)} />
      <PhotoModal
        open={open}
        onClose={() => setOpen(false)}
        title={`Hoá đơn đầu vào · lô ${date}`}
        hint="Chụp hoá đơn hoặc bảng kê 02"
        photo={photo}
        setPhoto={setPhoto}
        action={action}
        confirmLabel="Lưu hoá đơn"
        testID={`invoice-dialog-${date}`}
      >
        <Row>
          {PURCHASE_INVOICE_KINDS.map((k) => (
            <Button key={k} size="sm" variant={k === kind ? "default" : "outline"} label={PURCHASE_INVOICE_KIND_LABEL[k]} onPress={() => setKind(k)} />
          ))}
        </Row>
        <Field label="Số tiền (đ, không bắt buộc)" keyboardType="number-pad" value={amount} onChangeText={setAmount} />
        <Muted>Tệp PDF: tải lên từ trang web.</Muted>
      </PhotoModal>
    </>
  );
}
