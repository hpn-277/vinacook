import { db, type Enums, type Tables } from "./db";

export type StaffRole = Enums<"staff_role">;
export type Staff = Tables<"staff">;

export const ROLE_HOME: Record<StaffRole, string> = {
  admin: "/admin/orders",
  manager: "/admin/orders",
  accountant: "/admin/orders",
  sale: "/sale",
  factory: "/factory",
  driver: "/driver",
};

export const ROLE_LABEL: Record<StaffRole, string> = {
  admin: "Quản trị",
  manager: "Quản lý",
  accountant: "Kế toán",
  sale: "NVKD",
  factory: "Xưởng",
  driver: "Tài xế",
};

export async function staffByAuthUser(authUserId: string): Promise<Staff | null> {
  const { data } = await db().from("staff").select("*").eq("auth_user_id", authUserId).eq("active", true).maybeSingle();
  return data;
}

/**
 * Signing in with Zalo creates an auth user before any staff row exists (zalo_accounts). Supabase needs an email to
 * open a session, and Zalo shares none, so those users get a made-up address on a domain that can never receive mail.
 */
export const ZALO_EMAIL_DOMAIN = "zalo.invalid";
export const isZaloEmail = (email: string | null | undefined) => Boolean(email?.endsWith(`@${ZALO_EMAIL_DOMAIN}`));
