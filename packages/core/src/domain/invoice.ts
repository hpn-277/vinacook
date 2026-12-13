/** The buyer's VAT invoice details. An order's invoice is InvoiceInfo | null; null means KHÁCH LẺ (walk-in). */
export type InvoiceInfo = { company: string; taxId: string; address: string; email: string };

export type InvoiceIssue = { field: keyof InvoiceInfo; message: string };

export const WALK_IN = "KHÁCH LẺ";

/** Every invalid field of a requested invoice, each with its message. The API and the forms share it. */
export function invoiceIssues(i: InvoiceInfo): InvoiceIssue[] {
  const issues: InvoiceIssue[] = [];
  if (!i.company.trim()) issues.push({ field: "company", message: "Nhập tên công ty" });
  // Any format: company, branch, household business (CCCD)... the accountant checks it on the tax portal.
  if (!i.taxId.trim()) issues.push({ field: "taxId", message: "Nhập mã số thuế" });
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
