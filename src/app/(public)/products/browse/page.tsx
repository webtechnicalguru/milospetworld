import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CatalogueView, CATALOGUE_BASE_METADATA } from "@/components/products/catalogue-view";

/**
 * Filtered/sorted/paginated catalogue views. Dynamic by design — low traffic
 * compared to the static /products default view. Never indexed: canonical
 * stays /products and arbitrary combinations get noindex (SPEC-04 §20).
 */
export const metadata: Metadata = {
  ...CATALOGUE_BASE_METADATA,
  robots: { index: false, follow: true },
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function CatalogueBrowsePage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  const hasParams = Object.values(params).some((v) =>
    Array.isArray(v) ? v.some((x) => x) : v !== undefined && v !== "",
  );
  if (!hasParams) redirect("/products");
  return <CatalogueView params={params} />;
}
