-- The admin may press NHẬN SẢN XUẤT for a factory that forgot to (routes/days.ts); each time is logged here.
alter table admin_events drop constraint admin_events_action_check;
alter table admin_events add constraint admin_events_action_check
  check (action in ('unassign', 'reopen_day', 'edit_contact', 'driver_return', 'accept_for_factory'));
