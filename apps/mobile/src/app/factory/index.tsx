import { useQuery } from "@tanstack/react-query";
import { View } from "react-native";
import { formatKg } from "@noodle/core/domain/money";
import { FACTORY_JOB_STEP, type JobStatus } from "@noodle/core/domain/status";
import { JobBadge } from "@/components/status";
import { Badge, Body, Card, ConfirmButton, Heading, Loaded, Muted, Notice, Row, Screen, Title } from "@/components/ui";
import { api, json } from "@/lib/api";
import { useAction } from "@/lib/mutation";

export default function FactoryToday() {
  const query = useQuery({ queryKey: ["factory", "days"], queryFn: () => json(api.factory.days.$get()) });
  return (
    <Screen refreshing={query.isRefetching} onRefresh={query.refetch} testID="factory-today">
      <Title>Đơn đặt hàng</Title>
      <Muted>Trước khi công ty gửi đơn, xưởng thấy số kg dự kiến của cả ngày để chuẩn bị. Sau khi gửi, đây là số hàng chính thức của xưởng.</Muted>
      <Loaded query={query}>
        {(days) =>
          days.map((d) => (
            <Card key={d.date} testID={`factory-day-${d.date}`}>
              <Row style={{ flexWrap: "wrap" }}>
                <Heading>{d.label}</Heading>
                <Muted>· {d.date}</Muted>
                <Badge label={d.closed ? "Đã gửi" : "Dự kiến (chưa gửi)"} tone={d.closed ? "neutral" : "warning"} />
              </Row>
              {d.rows.length === 0 ? (
                <Muted>{d.closed ? "Xưởng không có đơn ngày này." : "Chưa có đơn."}</Muted>
              ) : (
                <>
                  {d.rows.map((r) => (
                    <Row key={r.key} style={{ justifyContent: "space-between" }}>
                      <View testID={d.closed ? `job-${r.key}` : `draft-${d.date}-${r.key}`} style={{ flex: 1, gap: 4 }}>
                        <Body style={{ fontWeight: "500" }}>{r.product}</Body>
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
                  {d.closed && <DayStep date={d.date} statuses={d.rows.map((r) => r.status)} />}
                  {!d.closed && <Muted>Tổng nhu cầu của cả ngày, chưa chia cho từng xưởng. Số kg có thể thay đổi đến khi công ty gửi đơn.</Muted>}
                </>
              )}
            </Card>
          ))
        }
      </Loaded>
    </Screen>
  );
}

/** The day's next factory step: confirm while any job waits at sent, then ship while any job is producing. */
function DayStep({ date, statuses }: { date: string; statuses: (JobStatus | null)[] }) {
  const from = (["sent", "producing"] as const).find((s) => statuses.includes(s));
  const action = useAction(() => api.factory.days[":date"].advance.$post({ param: { date }, json: { from: from! } }));
  if (!from) return statuses.includes("shipping") ? <Muted>Đã báo đang giao hàng. Chờ công ty nhận hàng.</Muted> : null;
  const step = FACTORY_JOB_STEP[from]!;
  return (
    <>
      <ConfirmButton label={step.label} confirm={`${step.label} ngày ${date}?`} testID={`factory-step-${date}`} pending={action.pending} onPress={() => action.run()} />
      <Notice result={action.result} />
    </>
  );
}
