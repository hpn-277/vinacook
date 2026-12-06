import type { Bucket } from "../http";
import { DomainError } from "@noodle/core/action";
import { PHOTO_EXTENSION, photoProblem } from "@noodle/core/domain/delivery-photo";

/** Stores the photo under delivery/<dir>/ and returns its path below delivery/, or null when no photo was attached. */
async function putDeliveryPhoto(bucket: Bucket, dir: string, value: File | string | null): Promise<string | null> {
  if (!(value instanceof File) || value.size === 0) return null;
  const problem = photoProblem(value);
  if (problem) throw new DomainError(problem);
  const path = `${dir}/${crypto.randomUUID()}.${PHOTO_EXTENSION[value.type]}`;
  await bucket.put(`delivery/${path}`, await value.arrayBuffer(), { httpMetadata: { contentType: value.type } });
  return path;
}

export const uploadDeliveryPhoto = (bucket: Bucket, orderId: number, value: File | string | null) => putDeliveryPhoto(bucket, String(orderId), value);

/** A factory's photo of the goods it delivered for one production date. */
export const uploadFactoryDeliveryPhoto = (bucket: Bucket, factoryId: number, date: string, value: File | string | null) =>
  putDeliveryPhoto(bucket, `factory/${factoryId}/${date}`, value);

export async function removeDeliveryPhoto(bucket: Bucket, path: string): Promise<void> {
  await bucket.delete(`delivery/${path}`);
}
