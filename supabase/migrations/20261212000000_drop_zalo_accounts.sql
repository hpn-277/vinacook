-- Zalo OAuth login removed: Zalo /me refuses non-VN IPs (-501), so it
-- never worked from Cloudflare. Staff log in by phone + password instead.
drop table if exists zalo_accounts;
