"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * Legacy/shared filtered catalogue URLs (/products?q=…) land on the static
 * /products page. Filtered views are dynamic and live at /products/browse —
 * redirect client-side so the static page never reads searchParams (which
 * would force per-request function execution for the whole catalogue).
 */
export function CatalogueParamRedirect() {
  const router = useRouter();
  useEffect(() => {
    const search = window.location.search;
    if (search.length > 1) router.replace(`/products/browse${search}`);
  }, [router]);
  return null;
}
