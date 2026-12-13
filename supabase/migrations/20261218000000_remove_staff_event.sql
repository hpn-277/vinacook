-- Removing an employee (POST /staff/:id/remove) is logged like the other admin actions.
alter table admin_events drop constraint admin_events_action_check;
alter table admin_events add constraint admin_events_action_check
  check (action in ('unassign', 'reopen_day', 'edit_contact', 'driver_return', 'accept_for_factory', 'remove_staff'));
