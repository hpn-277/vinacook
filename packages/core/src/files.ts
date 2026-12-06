/**
 * Top-level folders in the R2 bucket and who may read them through /files: anyone, any staff login, or (invoice) office
 * staff and the invoice's own factory (purchase-invoice.ts invoiceAccess).
 */
export const FOLDER_ACCESS = { delivery: "staff", products: "public", invoices: "invoice" } as const;
export type Folder = keyof typeof FOLDER_ACCESS;

export function fileUrl(folder: Folder, path: string): string {
  return `/files/${folder}/${path}`;
}

/** Staff-only URL; the API's /files route checks the login. */
export function deliveryPhotoUrl(path: string): string {
  return fileUrl("delivery", path);
}

export function invoiceFileUrl(path: string): string {
  return fileUrl("invoices", path);
}
