import type { Metadata } from "next";
import { CatalogueView, CATALOGUE_BASE_METADATA } from "@/components/products/catalogue-view";
import { CatalogueParamRedirect } from "@/components/products/catalogue-param-redirect";

export const dynamic = "force-static";
export const revalidate = 3600;

export const metadata: Metadata = CATALOGUE_BASE_METADATA;

/**
 * Static default catalogue view. Any query string means a filtered/sorted/
 * paginated view — those live on the dynamic /products/browse route so this
 * high-traffic page can serve from the ISR cache instead of invoking a
 * function (and querying the full catalogue) on every visit.
 */
export default async function ProductsPage() {
  return (
    <>
      <CatalogueParamRedirect />
      <CatalogueView params={{}} />
    </>
  );
}
