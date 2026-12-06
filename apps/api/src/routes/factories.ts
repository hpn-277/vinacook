import { Hono } from "hono";
import { z } from "zod";
import { check, DomainError, unwrap } from "@noodle/core/action";
import { db } from "@noodle/core/db";
import { id } from "@noodle/core/form";
import { can, valid } from "../http";

const optionalText = z.preprocess((v) => (typeof v === "string" && v.trim() !== "" ? v.trim() : null), z.string().max(200).nullable());
const factorySchema = z.object({
  name: z.string().trim().min(1, "Nhập tên xưởng").max(100),
  address: optionalText,
  phone: optionalText,
  active: z.boolean(),
});

export const factories = new Hono()
  .use(can("catalog.manage"))
  .post("/", valid("json", factorySchema), async (c) => {
    check(await db().from("factories").insert(c.req.valid("json")));
    return c.json({ message: "Đã thêm xưởng" });
  })
  .patch("/:id", valid("param", z.object({ id })), valid("json", factorySchema), async (c) => {
    check(await db().from("factories").update(c.req.valid("json")).eq("id", c.req.valid("param").id));
    return c.json({ message: "Đã lưu" });
  })
  /** A product is made by exactly one factory; this moves it here. Days already sent keep their jobs. */
  .post("/:id/products", valid("param", z.object({ id })), valid("json", z.object({ product_id: id })), async (c) => {
    const moved = unwrap(await db().from("products").update({ factory_id: c.req.valid("param").id }).eq("id", c.req.valid("json").product_id).select("name"));
    if (moved.length === 0) throw new DomainError("Không tìm thấy sản phẩm");
    return c.json({ message: `Đã chuyển ${moved[0].name} về xưởng này` });
  });
