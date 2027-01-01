import type { Metadata } from "next";
import Link from "next/link";
import { Container } from "@/components/ui/container";
import { Section } from "@/components/ui/section";
import { Heading } from "@/components/ui/heading";
import { PawIcon } from "@/components/ui/paw-icon";
import { StoreProductCard } from "@/components/store/product-card";
import { NewsletterForm } from "@/components/store/newsletter-form";
import { RecentlyViewed } from "@/components/store/recently-viewed";
import { listStoreProducts, listStoreCategories } from "@/lib/store/catalogue";
import {
  Truck,
  ShieldCheck,
  RotateCcw,
  BadgeCheck,
  UtensilsCrossed,
  Scissors,
  Puzzle,
  Bone,
  Footprints,
  Cpu,
} from "lucide-react";

export const metadata: Metadata = {
  alternates: { canonical: 'https://shop.milospetworld.com/' },
  title: "Shop Dog Products",
  description:
    "Curated dog products shipped fast from Milo's Pet World — tested picks for happy, healthy pups.",
};

export const dynamic = "force-static";
export const revalidate = 3600;

const TRUST = [
  { icon: Truck, title: "Fast shipping", text: "free US shipping on every order" },
  { icon: ShieldCheck, title: "Secure checkout", text: "Cards & PayPal" },
  { icon: RotateCcw, title: "30-day returns", text: "Hassle-free refunds" },
  { icon: BadgeCheck, title: "Vetted picks", text: "Researched by our editors" },
];

const CATEGORY_ICONS: Record<string, typeof Cpu> = {
  feeding: UtensilsCrossed,
  grooming: Scissors,
  toys: Puzzle,
  training: Bone,
  walking: Footprints,
  tech: Cpu,
};

export default async function ShopPage() {
  const [categories, allProducts] = await Promise.all([
    listStoreCategories(),
    listStoreProducts({ limit: 500 }),
  ]);

  // Group the full catalog into per-category sections for the homepage.
  const PER_CATEGORY = 8;
  const knownSlugs = new Set(categories.map((c) => c.slug));
  const categorySections = categories
    .map((c) => ({
      category: c,
      products: allProducts
        .filter((p) => p.category_slug === c.slug)
        .slice(0, PER_CATEGORY),
    }))
    .filter((s) => s.products.length > 0);
  const leftovers = allProducts.filter((p) => !knownSlugs.has(p.category_slug));
  if (leftovers.length > 0) {
    categorySections.push({
      category: { slug: "more", name: "More products", count: leftovers.length },
      products: leftovers.slice(0, PER_CATEGORY),
    });
  }

  return (
    <>
      {/* Hero */}
      <div className="border-b border-border bg-gradient-to-br from-primary-soft via-cream to-honey-light">
        <Container className="py-12 sm:py-16">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-bold uppercase tracking-wide text-primary shadow-sm">
              <PawIcon className="h-3.5 w-3.5" /> Milo&apos;s Store
            </span>
            <Heading level={1} variant="display" className="mt-4">
              Products our editors actually buy
            </Heading>
            <p className="mt-3 text-lg text-muted-foreground">
              No filler, no random gadgets — every item is researched, reviewed,
              and fulfilled fast from our vetted supplier network.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <a
                href="#products"
                className="inline-flex h-12 items-center rounded-[var(--radius-control)] bg-primary px-6 font-semibold text-white shadow-sm transition hover:bg-primary-dark"
              >
                Shop bestsellers
              </a>
              <Link
                href="https://milospetworld.com/guides"
                className="inline-flex h-12 items-center rounded-[var(--radius-control)] border border-border bg-white px-6 font-semibold text-charcoal transition hover:border-primary/40"
              >
                Read our guides
              </Link>
            </div>
          </div>
        </Container>
      </div>

      {/* Trust strip */}
      <div className="border-b border-border bg-white">
        <Container>
          <div className="grid grid-cols-2 gap-4 py-6 sm:grid-cols-4">
            {TRUST.map(({ icon: Icon, title, text }) => (
              <div key={title} className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary">
                  <Icon className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-sm font-bold text-charcoal">{title}</p>
                  <p className="text-xs text-muted-foreground">{text}</p>
                </div>
              </div>
            ))}
          </div>
        </Container>
      </div>

      {/* Category tiles */}
      {categories.length > 0 && (
        <Section className="pb-4">
          <Container>
            <Heading level={2} variant="section" className="mb-6">
              Shop by category
            </Heading>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {categories.map((c) => {
                const Icon = CATEGORY_ICONS[c.slug] ?? PawIcon;
                return (
                  <Link
                    key={c.slug}
                    href={`/store/category/${c.slug}`}
                    className="group flex flex-col items-center gap-2 rounded-[var(--radius-card)] border border-border bg-white p-5 text-center transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-[var(--shadow-popover)]"
                  >
                    <span className="flex h-11 w-11 items-center justify-center rounded-full bg-primary-soft text-primary transition group-hover:bg-primary group-hover:text-white">
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="text-sm font-bold capitalize text-charcoal">
                      {c.name}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {c.count} product{c.count === 1 ? "" : "s"}
                    </span>
                  </Link>
                );
              })}
            </div>
          </Container>
        </Section>
      )}

      <Section id="products">
        <Container>
          <RecentlyViewed />

          <div className="space-y-14">
            {categorySections.map(({ category: c, products: items }) => (
              <section key={c.slug}>
                <div className="mb-5 flex items-end justify-between gap-4">
                  <div>
                    <Heading level={2} variant="section" className="capitalize">
                      {c.name}
                    </Heading>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {items.length} product{items.length === 1 ? "" : "s"}
                    </p>
                  </div>
                  {c.slug !== "more" && (
                    <Link
                      href={`/store/category/${c.slug}`}
                      className="shrink-0 text-sm font-semibold text-primary hover:underline"
                    >
                      View all →
                    </Link>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                  {items.map((p) => (
                    <StoreProductCard key={p.id} product={p} />
                  ))}
                </div>
              </section>
            ))}
          </div>
        </Container>
      </Section>

      {/* Newsletter strip */}
      <Section className="bg-primary-soft/50">
        <Container>
          <div className="mx-auto max-w-xl text-center">
            <Heading level={2} variant="section">
              Never miss a drop
            </Heading>
            <p className="mt-2 text-muted-foreground">
              New products, restocks and member-only deals — straight to your inbox.
            </p>
            <div className="mx-auto mt-5 max-w-md">
              <NewsletterForm />
            </div>
          </div>
        </Container>
      </Section>
    </>
  );
}
