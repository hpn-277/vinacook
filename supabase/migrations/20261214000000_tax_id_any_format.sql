-- MST is taken as typed (company, branch, household business CCCD…); the accountant checks it on the tax portal.
alter table orders drop constraint orders_invoice_tax_id_check,
  add constraint orders_invoice_tax_id_check check (char_length(invoice_tax_id) between 1 and 30);
alter table customers drop constraint customers_default_invoice_tax_id_check,
  add constraint customers_default_invoice_tax_id_check check (char_length(default_invoice_tax_id) between 1 and 30);
