function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing env ${name}; see README (npm run env)`);
  return value;
}

export type ZaloConfig = { appId: string; secretKey: string; templateId: string };

export const env = {
  supabaseUrl: () => required("SUPABASE_URL"),
  publishableKey: () => required("SUPABASE_PUBLISHABLE_KEY"),
  secretKey: () => required("SUPABASE_SECRET_KEY"),
  sendSmsHookSecret: () => required("SEND_SMS_HOOK_SECRET"),
  /** Null until all three are set; local dev then prints OTPs instead of sending them. */
  zalo: (): ZaloConfig | null => {
    const { ZALO_APP_ID: appId, ZALO_SECRET_KEY: secretKey, ZALO_ZNS_TEMPLATE_ID: templateId } = process.env;
    return appId && secretKey && templateId ? { appId, secretKey, templateId } : null;
  },
};
