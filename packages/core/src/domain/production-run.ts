import { formatKg } from "./money";
import { JOB_STATUSES, type JobStatus } from "./status";

/**
 * A production run is one factory's jobs of one production date. Its jobs move together, except that the manager may receive
 * a run from any step, so the run's status is its least advanced job's.
 */
export function runStatus(statuses: readonly JobStatus[]): JobStatus {
  return JOB_STATUSES[Math.min(...statuses.map((s) => JOB_STATUSES.indexOf(s)))];
}

export type RunEvidence = { deliveryPhoto: boolean; invoices: number };

/** What a run must have on file before its jobs enter a status. guard_job_evidence in supabase/migrations holds the same rule. */
const REQUIRED_EVIDENCE: Partial<Record<JobStatus, { has: (e: RunEvidence) => boolean; problem: string }>> = {
  shipping: { has: (e) => e.deliveryPhoto, problem: "Cần ảnh giao hàng trước khi báo đã giao" },
  completed: { has: (e) => e.invoices > 0, problem: "Cần hoá đơn đầu vào hoặc bảng kê 02 để hoàn tất lô sản xuất" },
};

export function evidenceProblem(to: JobStatus, evidence: RunEvidence): string | null {
  const rule = REQUIRED_EVIDENCE[to];
  return rule && !rule.has(evidence) ? rule.problem : null;
}

/** Invoices belong to goods that left the factory: from "Xưởng đã giao" on (or received, if the factory skipped the button). */
export const invoiceOpen = (status: JobStatus) => JOB_STATUSES.indexOf(status) >= JOB_STATUSES.indexOf("shipping");

export type PackLine = { product_id: number; pack_name: string; kg_per_unit: number; pack_qty: number };
export type PackTotal = { pack_name: string; kg_per_unit: number; qty: number };

/** "3 × Bao 30 kg · 2 × Cây 5 kg": the size tells two packs of the same name apart. */
export const formatPacks = (packs: readonly PackTotal[]) => packs.map((p) => `${p.qty} × ${p.pack_name} ${formatKg(p.kg_per_unit)}`).join(" · ");

/**
 * How many of each pack to make per product, summed over every order: a factory sees totals, never single orders.
 * Packs are keyed by name and size, biggest first.
 */
export function packTotals(lines: readonly PackLine[]): Map<number, PackTotal[]> {
  const byProduct = new Map<number, Map<string, PackTotal>>();
  for (const l of lines) {
    const packs = byProduct.get(l.product_id) ?? new Map<string, PackTotal>();
    const key = `${l.pack_name}|${l.kg_per_unit}`;
    const total = packs.get(key) ?? { pack_name: l.pack_name, kg_per_unit: l.kg_per_unit, qty: 0 };
    total.qty = Math.round((total.qty + l.pack_qty) * 100) / 100;
    packs.set(key, total);
    byProduct.set(l.product_id, packs);
  }
  return new Map([...byProduct].map(([id, packs]) => [id, [...packs.values()].sort((a, b) => b.kg_per_unit - a.kg_per_unit)]));
}
