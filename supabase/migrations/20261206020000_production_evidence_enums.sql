-- A production run (one factory's jobs of one day) now ends at completed ("Hoàn tất"): after the company received the goods,
-- the input invoice (hoá đơn đầu vào) or bảng kê 02 is on file. The accountant may view runs and upload invoices.
-- New enum values cannot be used in the transaction that adds them, so the tables and rules follow in the next migration.
alter type job_status add value if not exists 'completed' after 'received';
alter type staff_role add value if not exists 'accountant';
