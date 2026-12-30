import type { Metadata } from "next";
import Link from "next/link";
import { Container } from "@/components/ui/container";
import { Section } from "@/components/ui/section";
import { Heading } from "@/components/ui/heading";
import { StoreProductCard } from "@/components/store/product-card";
import { listStoreProducts, listStoreCategories } from "@/lib/store/catalogue";
import { SearchX } from "lucide-react";

export const metadata: Metadata = {
  title: "Search the Store",
  description: "Search Milo's Pet World store for dog products.",
  robots: { index: false, follow: true },
};

type SearchParams = Promise<{ category?: string; q?: string }>;

export default async function StoreSearchPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const { category, q } = await searchParams;
  const query = q?.trim() || undefined;
  const [products, categories] = await Promise.all([
    listStoreProducts({ category, q: query, limit: 200 }),
    listStoreCategories(),
  ]);
  const activeCategoryName = categories.find((c) => c.slug === category)?.name;

  return (
    <Section className="pt-10 sm:pt-14">
      <Container>
        <div className="mb-8">
          <p className="text-sm text-muted-foreground">
            <Link href="/store" className="font-semibold text-primary hover:underline">
              Shop
            </Link>
            <span className="mx-2">/</span>
            Search
          </p>
          <Heading level={1} variant="section" className="mt-2">
            {query
              ? `Results for "${query}"`
              : `Shop ${activeCategoryName ?? category?.replace(/-/g, " ") ?? "all products"}`}
          </Heading>
          <p className="mt-2 text-sm text-muted-foreground">
            {products.length} product{products.length === 1 ? "" : "s"} found
          </p>
        </div>

        {products.length === 0 ? (
          <div className="rounded-[var(--radius-card)] border border-dashed border-border bg-white p-10 text-center">
            <SearchX className="mx-auto h-8 w-8 text-muted-foreground/50" />
            <p className="mt-3 font-semibold text-charcoal">
              {query ? `No products match "${query}"` : "No products here yet"}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {query
                ? "Try a different search — or browse the shop."
                : "Check back soon — new products drop regularly."}
            </p>
            <Link
              href="/store"
              className="mt-5 inline-flex h-11 items-center rounded-[var(--radius-control)] bg-primary px-6 font-semibold text-white shadow-sm transition hover:bg-primary-dark"
            >
              Browse all products
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {products.map((p) => (
              <StoreProductCard key={p.id} product={p} />
            ))}
          </div>
        )}
      </Container>
    </Section>
  );
}
