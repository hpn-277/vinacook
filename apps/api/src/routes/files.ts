import { Hono } from "hono";
import type { Context } from "hono";
import { db } from "@noodle/core/db";
import { invoiceAccess } from "@noodle/core/domain/purchase-invoice";
import { FOLDER_ACCESS, type Folder } from "@noodle/core/files";
import { staffByAuthUser } from "@noodle/core/staff";
import { authUserId, type ApiEnv } from "../http";

async function mayRead(c: Context, access: (typeof FOLDER_ACCESS)[Folder], path: string): Promise<boolean> {
  if (access === "public") return true;
  const id = await authUserId(c);
  const staff = id ? await staffByAuthUser(id) : null;
  if (!staff) return false;
  if (access === "staff") return true;
  const { data: invoice } = await db().from("purchase_invoices").select("factory_id").eq("file_path", path).maybeSingle();
  return invoice != null && invoiceAccess(staff, invoice.factory_id);
}

/** Serves the R2 bucket at /files/<folder>/<path>; see FOLDER_ACCESS for who reads what. Refusals answer 404. */
export const files = new Hono<ApiEnv>().get("/:folder/:path{.+}", async (c) => {
  const access = FOLDER_ACCESS[c.req.param("folder") as Folder];
  if (!access || !(await mayRead(c, access, c.req.param("path")))) return c.body(null, 404);
  const object = await c.env.FILES.get(`${c.req.param("folder")}/${c.req.param("path")}`);
  if (!object) return c.body(null, 404);
  return c.body(object.body, 200, {
    "Content-Type": object.httpMetadata?.contentType ?? "application/octet-stream",
    ETag: object.httpEtag,
    // Keys are random UUIDs and never overwritten, so a cached copy never goes stale.
    "Cache-Control": access === "public" ? "public, max-age=31536000, immutable" : "private, max-age=3600",
  });
});
