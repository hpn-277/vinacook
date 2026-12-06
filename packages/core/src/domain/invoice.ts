/** The buyer's VAT invoice details. An order's invoice is InvoiceInfo | null; null means KHÁCH LẺ (walk-in). */
export type InvoiceInfo = { company: string; taxId: string; address: string; email: string };

export type InvoiceIssue = { field: keyof InvoiceInfo; message: string };

export const WALK_IN = "KHÁCH LẺ";

/** "0123 456 789", "0123.456.789-001", "0123456789001" -> "0123456789" / "0123456789-001"; anything else -> null. */
export function normalizeTaxId(raw: string): string | null {
  if (!/^[\d\s.-]+$/.test(raw)) return null;
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10) return digits;
  if (digits.length === 13) return `${digits.slice(0, 10)}-${digits.slice(10)}`;
  return null;
}

/** Every invalid field of a requested invoice, each with its message. The API and the forms share it. */
export function invoiceIssues(i: InvoiceInfo): InvoiceIssue[] {
  const issues: InvoiceIssue[] = [];
  if (!i.company.trim()) issues.push({ field: "company", message: "Nhập tên công ty" });
  if (!/^\d{10}(-\d{3})?$/.test(i.taxId)) issues.push({ field: "taxId", message: "Mã số thuế gồm 10 hoặc 13 số" });
  if (!i.address.trim()) issues.push({ field: "address", message: "Nhập địa chỉ xuất hoá đơn" });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(i.email)) issues.push({ field: "email", message: "Email không hợp lệ" });
  return issues;
}

export function invoiceLabel(i: InvoiceInfo | null): string {
  return i ? `${i.company} · MST ${i.taxId}` : WALK_IN;
}

/** Rows store the four columns all-or-none (a check constraint), so one missing column means no invoice. */
export function invoiceFromColumns(c: { company: string | null; taxId: string | null; address: string | null; email: string | null }): InvoiceInfo | null {
  return c.company && c.taxId && c.address && c.email ? { company: c.company, taxId: c.taxId, address: c.address, email: c.email } : null;
}
