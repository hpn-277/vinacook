import { Hono } from "hono";
import { z } from "zod";
import { check, DomainError, unwrap } from "@noodle/core/action";
import { db } from "@noodle/core/db";
import { STANDARD_PACKS } from "@noodle/core/domain/catalog";
import { evidenceProblem } from "@noodle/core/domain/production-run";
import { FACTORY_JOB_STEP } from "@noodle/core/domain/status";
import { id } from "@noodle/core/form";
import { factoryDays, factoryMonth, factoryProducts } from "@noodle/core/queries/factory";
import { role, valid, type ApiEnv, type Bucket } from "../http";
import { removeDeliveryPhoto, uploadFactoryDeliveryPhoto } from "../lib/delivery-photos";
import { uploadProductImage } from "../lib/product-images";

const dateParam = valid("param", z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày không hợp lệ") }));

/** multipart/form-data: the fields plus an optional `image_file`. `price_per_kg` is proposed for every pack. */
const productForm = z.object({
  name: z.string().trim().min(1, "Nhập tên sản phẩm").max(100),
  price_per_kg: z.coerce.number().int("Giá phải là số nguyên").positive("Giá phải > 0"),
  description: z.preprocess((v) => (typeof v === "string" && v.trim() !== "" ? v.trim() : null), z.string().max(1000, "Mô tả tối đa 1000 ký tự").nullable()),
  image_file: z.instanceof(File).or(z.literal("")).optional(),
});

/** The picture is only ever an upload to R2; editing without picking a new file keeps the current one. */
async function productRow(bucket: Bucket, { image_file, price_per_kg: _price, ...fields }: z.infer<typeof productForm>) {
  const imageUrl = await uploadProductImage(bucket, image_file ?? null);
  return imageUrl ? { ...fields, image_url: imageUrl } : fields;
}

/** A factory proposes products it makes; they stay hidden from customers until the admin approves them. */
export const factory = new Hono<ApiEnv>()
  .use(role("factory"))
  .get("/days", async (c) => c.json(await factoryDays(c.get("staff").factory_id!)))
  .get("/month", valid("query", z.object({ month: z.string().optional() })), async (c) => c.json(await factoryMonth(c.get("staff").factory_id!, c.req.valid("query").month)))
  /** "NHẬN SẢN XUẤT": the factory accepts a sent day (sent -> producing). */
  .post("/days/:date/accept", dateParam, async (c) => {
    const step = FACTORY_JOB_STEP.sent;
    const moved = unwrap(
      await db().rpc("advance_factory_jobs", { p_factory_id: c.get("staff").factory_id!, p_date: c.req.valid("param").date, p_from: "sent", p_to: step.to }),
    );
    if (moved === 0) throw new DomainError("Không còn hàng nào chờ nhận sản xuất, tải lại trang");
    return c.json({ message: step.done });
  })
  /** "ĐÃ GIAO": multipart/form-data with the required `photo` of the delivered goods (producing -> shipping). */
  .post("/days/:date/deliver", dateParam, valid("form", z.object({ photo: z.instanceof(File).or(z.literal("")).optional() })), async (c) => {
    const me = c.get("staff");
    const { date } = c.req.valid("param");
    const photo = c.req.valid("form").photo;
    const problem = evidenceProblem("shipping", { deliveryPhoto: photo instanceof File && photo.size > 0, invoices: 0 });
    if (problem) throw new DomainError(problem);
    const path = (await uploadFactoryDeliveryPhoto(c.env.FILES, me.factory_id!, date, photo ?? null))!;
    const moved = await db().rpc("mark_factory_delivered", { p_factory_id: me.factory_id!, p_date: date, p_photo_path: path, p_staff_id: me.id });
    if (moved.error || moved.data === 0) await removeDeliveryPhoto(c.env.FILES, path);
    if (unwrap(moved) === 0) throw new DomainError("Không còn hàng nào đang sản xuất, tải lại trang");
    return c.json({ message: FACTORY_JOB_STEP.producing.done });
  })
  .get("/products", async (c) => c.json(await factoryProducts(c.get("staff").factory_id!)))
  .post("/products", valid("form", productForm), async (c) => {
    const me = c.get("staff");
    const created = unwrap(
      await db()
        .from("products")
        .insert({ ...(await productRow(c.env.FILES, c.req.valid("form"))), factory_id: me.factory_id!, status: "pending", active: false, submitted_by: me.id })
        .select("id")
        .single(),
    );
    const price = c.req.valid("form").price_per_kg;
    check(await db().from("product_packs").insert(STANDARD_PACKS.map((pk) => ({ ...pk, product_id: created.id, price_per_kg: price }))));
    return c.json({ message: "Đã gửi sản phẩm, chờ quản lý duyệt" });
  })
  /** Only its own products still under review or sent back; an approved product is the admin's to change. */
  .patch("/products/:id", valid("param", z.object({ id })), valid("form", productForm), async (c) => {
    const updated = unwrap(
      await db()
        .from("products")
        .update({ ...(await productRow(c.env.FILES, c.req.valid("form"))), status: "pending", reject_reason: null })
        .eq("id", c.req.valid("param").id)
        .eq("factory_id", c.get("staff").factory_id!)
        .in("status", ["pending", "rejected"])
        .select("id"),
    );
    if (updated.length === 0) throw new DomainError("Sản phẩm đã được duyệt hoặc không thuộc xưởng của bạn");
    check(await db().from("product_packs").update({ price_per_kg: c.req.valid("form").price_per_kg }).eq("product_id", updated[0].id));
    return c.json({ message: "Đã gửi lại để quản lý duyệt" });
  });
