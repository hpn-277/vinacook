/**
 * A staff phone in stored local form ("09xxxxxxxx" VN, "04xxxxxxxx" AU mobile) as Supabase Auth and Zalo want it:
 * E.164 digits without the plus. Twin of public.auth_phone() in supabase/migrations; keep the two in step.
 */
export function toAuthPhone(local: string): string {
  return /^04\d{8}$/.test(local) ? `61${local.slice(1)}` : `84${local.slice(1)}`;
}
