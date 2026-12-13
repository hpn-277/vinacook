import { api } from "@/lib/api";
import type { Country } from "@noodle/core/domain/destination";
import type { ShipFailReason } from "@noodle/core/domain/shipping";
import type { OrderStatus } from "@noodle/core/domain/status";
import type { StaffRole } from "@noodle/core/staff";

const text = (fd: FormData, name: string) => String(fd.get(name) ?? "");
const num = (fd: FormData, name: string) => Number(fd.get(name));
const optNum = (fd: FormData, name: string) => (fd.get(name) == null || fd.get(name) === "" ? null : Number(fd.get(name)));
const ids = (fd: FormData, name: string) => fd.getAll(name).map(Number);
const checked = (fd: FormData, name: string) => fd.get(name) === "on";
const param = (fd: FormData, name = "order_id") => ({ id: text(fd, name) });
const day = (fd: FormData) => ({ date: text(fd, "date") });
const multipart = (url: URL, method: "POST" | "PATCH", fd: FormData) => fetch(url, { method, body: fd });

const staffFields = (fd: FormData) => ({
  role: text(fd, "role") as StaffRole,
  name: text(fd, "name"),
  phone: text(fd, "phone") || null,
  commission_pct: optNum(fd, "commission_pct"),
  factory_id: optNum(fd, "factory_id"),
});

/** The fields of components/DestinationFields. */
export const destination = (fd: FormData) => ({
  country: (text(fd, "country") || "VN") as Country,
  region: text(fd, "region"),
  district: text(fd, "district"),
  postcode: text(fd, "postcode") || null,
  address: text(fd, "address"),
  company: text(fd, "company") || null,
});

/** The fields of components/InvoiceFields; unchecked means KHÁCH LẺ. */
export const invoice = (fd: FormData) =>
  checked(fd, "invoice")
    ? { company: text(fd, "invoice_company"), taxId: text(fd, "invoice_tax_id"), address: text(fd, "invoice_address"), email: text(fd, "invoice_email") }
    : null;

const contact = (fd: FormData) => ({
  name: text(fd, "name"),
  phone: text(fd, "phone"),
  destination: destination(fd),
  invoice: invoice(fd),
  note: text(fd, "note"),
  delivery_date: text(fd, "delivery_date"),
});

/**
 * Every web form's write, keyed by name so server components can pass one to <ActionForm>.
 * Each maps the form's fields onto its API call; the API owns validation and the messages.
 */
export const mutations = {
  login: (fd: FormData) => api.auth.login.$post({ json: { email: text(fd, "email"), password: text(fd, "password") } }),
  otpSend: (fd: FormData) => api.auth.otp.send.$post({ json: { phone: text(fd, "phone") } }),
  otpVerify: (fd: FormData) => api.auth.otp.verify.$post({ json: { phone: text(fd, "phone"), token: text(fd, "token") } }),
  logout: () => api.auth.logout.$post(),
  requestReset: (fd: FormData) => api.auth["forgot-password"].$post({ json: { email: text(fd, "email") } }),
  setPassword: (fd: FormData) => api.auth["set-password"].$post({ json: { password: text(fd, "password"), confirm: text(fd, "confirm") } }),

  /** The cart's HUỶ ĐƠN: `code` and the `phone` the order was placed with. */
  customerCancelOrder: (fd: FormData) => api.shop.orders[":code"].cancel.$post({ param: { code: text(fd, "code") }, json: { phone: text(fd, "phone") } }),
  saleCancelOrder: (fd: FormData) => api.sale.orders[":code"].cancel.$post({ param: { code: text(fd, "code") } }),
  placeCustomerOrder: (fd: FormData) => api.shop.orders.$post({ json: { ...contact(fd), items: JSON.parse(text(fd, "items") || "[]") } }),
  /** Quantities come as `qty_<packId>` inputs; blanks and zeros are not ordered. */
  placeStaffOrder: (fd: FormData) =>
    api.shop["staff-orders"].$post({
      json: {
        ...contact(fd),
        ship_charge: num(fd, "ship_charge"),
        items: [...fd.entries()]
          .filter(([k, v]) => k.startsWith("qty_") && typeof v === "string" && v.trim() !== "" && Number(v) !== 0)
          .map(([k, v]) => ({ pack_id: Number(k.slice(4)), pack_qty: Number(v) })),
      },
    }),

  reviewOrder: (fd: FormData) =>
    api.reviews[":id"].$post({
      param: param(fd),
      json: text(fd, "decision") === "approved" ? { decision: "approved" } : { decision: "rejected", note: text(fd, "note") },
    }),
  moveOrder: (fd: FormData) => api.orders[":id"].move.$post({ param: param(fd), json: { to: text(fd, "to") as OrderStatus } }),
  editContact: (fd: FormData) =>
    api.orders[":id"].contact.$patch({ param: param(fd), json: { phone: text(fd, "phone"), destination: destination(fd) } }),
  saveShipping: (fd: FormData) =>
    api.orders[":id"].shipping.$patch({ param: param(fd), json: { bl_no: text(fd, "bl_no"), loading_port: text(fd, "loading_port") } }),
  assignDriver: (fd: FormData) => api.orders.assign.$post({ json: { driver_id: num(fd, "driver_id"), order_ids: ids(fd, "order_id") } }),

  closeDay: (fd: FormData) => api.days[":date"].close.$post({ param: day(fd) }),
  acceptForFactory: (fd: FormData) => api.days[":date"].factories[":factory_id"].accept.$post({ param: { ...day(fd), factory_id: text(fd, "factory_id") } }),
  receiveFactory: (fd: FormData) => api.days[":date"].receive.$post({ param: day(fd), json: { factory_ids: ids(fd, "factory_id") } }),
  unassignDay: (fd: FormData) => api.days[":date"].unassign.$post({ param: day(fd) }),
  reopenDay: (fd: FormData) => api.days[":date"].reopen.$post({ param: day(fd) }),

  saveProduct: (fd: FormData) =>
    fd.get("id") ? multipart(api.products[":id"].$url({ param: param(fd, "id") }), "PATCH", fd) : multipart(api.products.$url(), "POST", fd),
  savePacks: (fd: FormData) => multipart(api.products[":id"].packs.$url({ param: param(fd, "product_id") }), "POST", fd),
  approveProduct: (fd: FormData) => api.products[":id"].approve.$post({ param: param(fd, "id") }),
  rejectProduct: (fd: FormData) => api.products[":id"].reject.$post({ param: param(fd, "id"), json: { reason: text(fd, "reason") } }),

  saveFactory: (fd: FormData) => {
    const json = { name: text(fd, "name"), address: text(fd, "address"), phone: text(fd, "phone"), active: checked(fd, "active") };
    return fd.get("id") ? api.factories[":id"].$patch({ param: param(fd, "id"), json }) : api.factories.$post({ json });
  },

  assignProductToFactory: (fd: FormData) =>
    api.factories[":id"].products.$post({ param: param(fd, "factory_id"), json: { product_id: num(fd, "product_id") } }),

  createStaff: (fd: FormData) => api.staff.$post({ json: { email: text(fd, "email"), ...staffFields(fd) } }),
  updateStaff: (fd: FormData) => api.staff[":id"].$patch({ param: param(fd, "id"), json: { active: checked(fd, "active"), ...staffFields(fd) } }),
  sendPasswordLink: (fd: FormData) => api.staff[":id"]["password-link"].$post({ param: param(fd, "id") }),

  departOrders: (fd: FormData) => api.driver.orders.depart.$post({ json: { order_ids: ids(fd, "order_id") } }),
  completeDelivery: (fd: FormData) => multipart(api.driver.orders[":id"].complete.$url({ param: param(fd) }), "POST", fd),
  failDelivery: (fd: FormData) => api.driver.orders[":id"].fail.$post({ param: param(fd), json: { reason: text(fd, "reason") } }),
  bookShip: (fd: FormData) => multipart(api.ship[":id"].book.$url({ param: param(fd) }), "POST", fd),
  shipDelivered: (fd: FormData) => multipart(api.ship[":id"].delivered.$url({ param: param(fd) }), "POST", fd),
  shipFailed: (fd: FormData) =>
    api.ship[":id"].fail.$post({ param: param(fd), json: { reason: text(fd, "reason") as ShipFailReason, note: text(fd, "note") || undefined } }),
  returnOrder: (fd: FormData) => api.driver.orders[":id"].return.$post({ param: param(fd), json: { reason: text(fd, "reason") } }),

  acceptFactoryDay: (fd: FormData) => api.factory.days[":date"].accept.$post({ param: day(fd) }),
  /** Fields `date` and the required `photo`. */
  deliverFactoryDay: (fd: FormData) => multipart(api.factory.days[":date"].deliver.$url({ param: day(fd) }), "POST", fd),
  submitProduct: (fd: FormData) =>
    fd.get("id") ? multipart(api.factory.products[":id"].$url({ param: param(fd, "id") }), "PATCH", fd) : multipart(api.factory.products.$url(), "POST", fd),

  /** Fields of components/InvoiceUploadDialog: `file`, `kind`, and optionally the run (`factory_id`, `production_date`). */
  uploadInvoice: (fd: FormData) => multipart(api.invoices.$url(), "POST", fd),
  deleteInvoice: (fd: FormData) => api.invoices[":id"].$delete({ param: param(fd, "id") }),

  setCustomerDiscount: (fd: FormData) => api.orders[":id"]["customer-discount"].$post({ param: param(fd, "order_id"), json: { discount_pct: num(fd, "discount_pct") } }),
  setShipCharge: (fd: FormData) => api.orders[":id"]["ship-charge"].$post({ param: param(fd, "order_id"), json: { ship_charge: num(fd, "ship_charge") } }),

  setPayment: (fd: FormData) =>
    api.payments.$post({ json: { order_ids: ids(fd, "order_id"), paid: text(fd, "paid") === "paid", note: text(fd, "note") || undefined } }),
} satisfies Record<string, (fd: FormData) => Promise<Response>>;

export type Mutation = keyof typeof mutations;

export type MutationResult = { ok: true; message?: string; redirect?: string; code?: string } | { ok: false; error: string; fields?: Record<string, string> } | null;

export async function submit(mutation: Mutation, fd: FormData): Promise<NonNullable<MutationResult>> {
  try {
    const res = await mutations[mutation](fd);
    const body = (await res.json().catch(() => ({}))) as { message?: string; redirect?: string; code?: string; error?: string; fields?: Record<string, string> };
    if (!res.ok) return { ok: false, error: body.error ?? "Có lỗi xảy ra, vui lòng thử lại", fields: body.fields };
    return { ok: true, message: body.message, redirect: body.redirect, code: body.code };
  } catch {
    return { ok: false, error: "Không kết nối được máy chủ, vui lòng thử lại" };
  }
}
