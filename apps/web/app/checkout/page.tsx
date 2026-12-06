import { PublicShell } from "@/components/shop/PublicShell";
import { PageTitle } from "@/components/page-title";
import { deliveryOptions, loadCatalog } from "@noodle/core/orders";
import { CheckoutForm } from "./CheckoutForm";

export default async function CheckoutPage({ searchParams }: PageProps<"/checkout">) {
  const sp = await searchParams;
  const [catalog, delivery] = await Promise.all([loadCatalog(), deliveryOptions()]);
  const reorder = typeof sp.from === "string" ? { code: sp.from, skipped: typeof sp.skipped === "string" ? sp.skipped.split("; ") : [] } : null;
  return (
    <PublicShell>
      <PageTitle>Giỏ hàng</PageTitle>
      <CheckoutForm catalog={catalog} reorder={reorder} delivery={delivery} />
    </PublicShell>
  );
}
