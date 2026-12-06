import { Hono } from "hono";
import { z } from "zod";
import { check, unwrap } from "@noodle/core/action";
import { db } from "@noodle/core/db";
import { bookingFields, carrierName, failureFields, failureText } from "@noodle/core/domain/shipping";
import { id } from "@noodle/core/form";
import { can, valid, type ApiEnv } from "../http";
import { removeDeliveryPhoto, uploadDeliveryPhoto } from "../lib/delivery-photos";

const orderParam = valid("param", z.object({ id }));
const photo = (missing: string) => z.instanceof(File, { message: missing }).refine((f) => f.size > 0, missing);

/** Stores the photo, runs `write`, and removes the photo again if the write is refused. */
async function withPhoto(bucket: ApiEnv["Bindings"]["FILES"], orderId: number, file: File, write: (path: string) => Promise<void>) {
  const path = (await uploadDeliveryPhoto(bucket, orderId, file))!;
  try {
    await write(path);
  } catch (e) {
    await removeDeliveryPhoto(bucket, path);
    throw e;
  }
}

const orderCode = async (orderId: number) => unwrap(await db().from("orders").select("code").eq("id", orderId).single()).code;

/**
 * "Ship ngoài": an outside carrier delivers a received order instead of a driver. The admin, the manager, or the sale the order
 * is credited to books it (fee and booking photo required) and records the outcome; the SQL functions enforce who and when.
 */
export const ship = new Hono<ApiEnv>()
  .use(can("orders.ship"))
  .post("/:id/book", orderParam, valid("form", z.intersection(bookingFields, z.object({ photo: photo("Chụp ảnh đặt ship hoặc chuyển khoản") }))), async (c) => {
    const { id: orderId } = c.req.valid("param");
    const { carrier, fee, shipperName, shipperPhone, note, photo: file } = c.req.valid("form");
    const other = carrier.kind === "other" ? carrier.name : null;
    const name = carrierName(carrier.kind, other);
    await withPhoto(c.env.FILES, orderId, file, async (path) => {
      check(
        await db().rpc("book_external_shipment", {
          p_order_id: orderId,
          p_staff_id: c.get("staff").id,
          p_carrier: carrier.kind,
          p_carrier_label: name,
          p_fee: fee,
          p_photo_path: path,
          p_carrier_other: other ?? undefined,
          p_shipper_name: shipperName ?? undefined,
          p_shipper_phone: shipperPhone ?? undefined,
          p_note: note ?? undefined,
        }),
      );
    });
    return c.json({ message: `Đã đặt ship ${name}` });
  })
  .post("/:id/delivered", orderParam, valid("form", z.object({ photo: photo("Chụp ảnh giao hàng") })), async (c) => {
    const { id: orderId } = c.req.valid("param");
    await withPhoto(c.env.FILES, orderId, c.req.valid("form").photo, async (path) => {
      check(
        await db().rpc("finish_external_shipment", {
          p_order_id: orderId,
          p_staff_id: c.get("staff").id,
          p_outcome: "delivered",
          p_photo_path: path,
        }),
      );
    });
    return c.json({ message: `Đơn ${await orderCode(orderId)} đã giao` });
  })
  .post("/:id/fail", orderParam, valid("json", failureFields), async (c) => {
    const { id: orderId } = c.req.valid("param");
    const failure = c.req.valid("json");
    check(
      await db().rpc("finish_external_shipment", {
        p_order_id: orderId,
        p_staff_id: c.get("staff").id,
        p_outcome: "failed",
        p_fail_reason: failure.reason,
        p_fail_note: failure.note ?? undefined,
        p_fail_text: failureText(failure),
      }),
    );
    return c.json({ message: `Đơn ${await orderCode(orderId)} giao thất bại` });
  });
