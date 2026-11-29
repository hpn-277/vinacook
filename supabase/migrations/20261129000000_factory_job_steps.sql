-- A factory now reports its own progress on a sent day: sent ("Chờ xác nhận") -> producing (factory confirmed the order)
-- -> shipping ("Đang giao hàng", goods done and on the way) -> received (manager). New enum values cannot be used in the
-- transaction that adds them, so the default, transitions and functions follow in the next migration.
alter type job_status add value if not exists 'sent' before 'producing';
alter type job_status add value if not exists 'shipping' after 'producing';
