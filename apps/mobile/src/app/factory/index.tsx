import { useQuery } from "@tanstack/react-query";
import { Linking, View } from "react-native";
import { formatKg } from "@noodle/core/domain/money";
import { invoiceOpen } from "@noodle/core/domain/production-run";
import { PURCHASE_INVOICE_KIND_LABEL } from "@noodle/core/domain/purchase-invoice";
import { FACTORY_JOB_STEP } from "@noodle/core/domain/status";
import type { ProductionRun } from "@noodle/core/queries/production-runs";
import { DeliverButton, InvoiceUpload } from "@/components/factory/RunActions";
import { JobBadge } from "@/components/status";
import { Badge, Body, Button, Card, ConfirmButton, Heading, Loaded, Muted, Notice, Row, Screen, Title } from "@/components/ui";
import { api, fileUri, json } from "@/lib/api";
import { useAction } from "@/lib/mutation";

const STATUS_NOTE: Partial<Record<ProductionRun["status"], string>> = {
  shipping: "Đã báo giao hàng. Chờ công ty nhận hàng.",
  received: "Công ty đã nhận hàng.",
  completed: "Lô sản xuất đã hoàn tất.",
};

export default function FactoryToday() {
  const query = useQuery({ queryKey: ["factory", "days"], queryFn: () => json(api.factory.days.$get()) });
  return (
    <Screen refreshing={query.isRefetching} onRefresh={query.refetch} testID="factory-today">
      <Title>Đơn đặt hàng</Title>
      <Muted>Tổng số cần sản xuất theo sản phẩm và quy cách, cộng từ mọi đơn. Sau khi công ty gửi đơn: NHẬN SẢN XUẤT, giao xong bấm ĐÃ GIAO kèm ảnh, rồi tải hoá đơn đầu vào.</Muted>
      <Loaded query={query}>
        {(days) =>
          days.map((d) => (
            <Card key={d.date} testID={`factory-day-${d.date}`}>
              <Row style={{ flexWrap: "wrap" }}>
                <Heading>{d.label}</Heading>
                <Muted>· {d.date}</Muted>
                {d.run ? <JobBadge status={d.run.status} /> : <Badge label={d.closed ? "Đã gửi" : "Dự kiến (chưa gửi)"} tone={d.closed ? "neutral" : "warning"} />}
              </Row>
              {d.rows.length === 0 ? (
                <Muted>{d.closed ? "Xưởng không có đơn ngày này." : "Chưa có đơn."}</Muted>
              ) : (
                <>
                  {d.rows.map((r) => (
                    <Row key={r.key} style={{ justifyContent: "space-between" }}>
                      <View testID={d.closed ? `job-${r.key}` : `draft-${d.date}-${r.key}`} style={{ flex: 1, gap: 4 }}>
                        <Body style={{ fontWeight: "500" }}>{r.product}</Body>
                        {r.packs.length > 0 && <Muted>{r.packs.map((p) => `${p.qty} × ${p.pack_name}`).join(" · ")}</Muted>}
                        {r.status ? <JobBadge status={r.status} /> : <Badge label="Dự kiến" />}
                      </View>
                      <Body>{formatKg(r.kg)}</Body>
                    </Row>
                  ))}
                  <Row style={{ justifyContent: "space-between", borderTopWidth: 1, borderColor: "#E5E5E5", paddingTop: 8 }}>
                    <Body style={{ fontWeight: "600" }}>Tổng</Body>
                    <Body testID={`day-total-${d.date}`} style={{ fontWeight: "600" }}>
                      {formatKg(d.rows.reduce((s, r) => s + r.kg, 0))}
                    </Body>
                  </Row>
                  {d.run && <RunSteps run={d.run} />}
                  {!d.closed && <Muted>Số dự kiến có thể thay đổi đến khi công ty gửi đơn.</Muted>}
                </>
              )}
            </Card>
          ))
        }
      </Loaded>
    </Screen>
  );
}

/** NHẬN SẢN XUẤT, then ĐÃ GIAO with a photo, then the invoice; plus what is already on file. */
function RunSteps({ run }: { run: ProductionRun }) {
  const accept = useAction(() => api.factory.days[":date"].accept.$post({ param: { date: run.date } }));
  return (
    <View style={{ gap: 8 }}>
      {run.status === "sent" && (
        <>
          <ConfirmButton
            size="lg"
            label={FACTORY_JOB_STEP.sent.label}
            confirm={`Nhận sản xuất ngày ${run.date}?`}
            testID={`factory-accept-${run.date}`}
            pending={accept.pending}
            onPress={() => accept.run()}
          />
          <Notice result={accept.result} />
        </>
      )}
      {run.status === "producing" && <DeliverButton date={run.date} />}
      {STATUS_NOTE[run.status] && <Muted>{STATUS_NOTE[run.status]}</Muted>}
      {run.delivery && <Button variant="ghost" size="sm" label="Xem ảnh giao hàng" onPress={() => Linking.openURL(fileUri(run.delivery!.photoUrl))} />}
      {run.invoices.map((i) => (
        <Button
          key={i.id}
          variant="ghost"
          size="sm"
          label={`${PURCHASE_INVOICE_KIND_LABEL[i.kind]} (${i.isPdf ? "PDF" : "ảnh"}) · ${i.invoiceDate}`}
          onPress={() => Linking.openURL(fileUri(i.url))}
        />
      ))}
      {invoiceOpen(run.status) && run.invoices.length === 0 && <Muted>Chưa có hoá đơn đầu vào. Lô chỉ hoàn tất khi có hoá đơn hoặc bảng kê 02.</Muted>}
      {invoiceOpen(run.status) && <InvoiceUpload date={run.date} />}
    </View>
  );
}
