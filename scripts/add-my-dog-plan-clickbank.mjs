// Adds My Dog Plan Quiz as a conservatively reviewed ClickBank digital-training
// product after live vendor/hoplink verification. Run:
//   node scripts/add-my-dog-plan-clickbank.mjs [--dry-run]
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const env = Object.fromEntries(
  readFileSync(join(root, ".env.prod"), "utf8").split(/\r?\n/)
    .filter((l) => l.includes("=") && !l.trim().startsWith("#"))
    .map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^"|"$/g, "")];
    }),
);
const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const DRY = process.argv.includes("--dry-run");
const RETRIEVED = "2026-12-30";
const REVIEWER_ID = "51dafabe-b47f-4372-81c2-c56664509081";
const AFFILIATE_NICKNAME = "milospets";
const VENDOR = "dogplanqz";
const SLUG = "my-dog-plan-quiz";
const OFFICIAL_URL = "https://mydogplanquiz.com/";
const AFFILIATE_URL = `https://hop.clickbank.net/?affiliate=${AFFILIATE_NICKNAME}&vendor=${VENDOR}&tid=milos_catalog`;
const IMAGE_URL = "https://mydogplanquiz.com/images/mydogplan_bundle.png";
const AVSAB_URL = "https://www.avsab.org/wp-content/uploads/2021/08/AVSAB-Humane-Dog-Training-Position-Statement-2021.pdf";
const PLOS_URL = "https://pmc.ncbi.nlm.nih.gov/articles/PMC7743949/";

if (DRY) {
  console.log(`DRY RUN — would publish ${SLUG} using ${AFFILIATE_URL}`);
  process.exit(0);
}

async function rpc(fn, args) {
  const { error } = await sb.rpc(fn, args);
  if (error) throw new Error(`${fn}: ${error.message}`);
}

async function sourceFor({ name, url, publisher, source_type = "scientific_research", reliability = "primary", notes, permission }) {
  const { data: ex } = await sb.from("research_sources").select("id").eq("url", url).maybeSingle();
  if (ex) return ex.id;
  const { data, error } = await sb.from("research_sources").insert({
    name,
    url,
    publisher,
    source_type,
    reliability_class: reliability,
    usage_permission: permission ?? "bibliographic citation and abstract-level facts only; no full-text reproduction",
    notes,
  }).select("id").single();
  if (error) throw new Error(`research_sources ${url}: ${error.message}`);
  return data.id;
}

async function addEvidence(productId, sourceId, type, locator, notes, reliability = "primary") {
  const { data: dup } = await sb.from("evidence_items").select("id")
    .eq("product_id", productId).eq("locator", locator).maybeSingle();
  if (dup) return dup.id;
  const { data, error } = await sb.from("evidence_items").insert({
    product_id: productId,
    source_id: sourceId,
    evidence_type: type,
    locator,
    reliability_class: reliability,
    collected_at: `${RETRIEVED}T00:00:00Z`,
    notes,
  }).select("id").single();
  if (error) throw new Error(`evidence_items ${locator}: ${error.message}`);
  return data.id;
}

async function approveVersion(version, notes) {
  const { data: existing } = await sb.from("content_reviews").select("id")
    .eq("content_version_id", version.id).eq("reviewer_id", REVIEWER_ID)
    .eq("decision", "approved").maybeSingle();
  if (!existing) {
    const { error } = await sb.from("content_reviews").insert({
      content_version_id: version.id,
      reviewer_id: REVIEWER_ID,
      decision: "approved",
      notes,
      checklist: {
        claims_checked: true,
        owner_instruction: true,
        live_hoplink_checked: true,
        no_hands_on_access: true,
      },
    });
    if (error) throw new Error(`content_reviews: ${error.message}`);
  }
  const { error } = await sb.from("content_versions").update({
    status: "approved",
    approved_by: REVIEWER_ID,
    approved_at: new Date().toISOString(),
  }).eq("id", version.id);
  if (error) throw new Error(`approve version: ${error.message}`);
}

const { data: dog } = await sb.from("pet_types").select("id").eq("key", "dog").single();
const { data: us } = await sb.from("markets").select("id").eq("code", "US").single();
const { data: trainingCat } = await sb.from("categories").select("id").eq("slug", "training").single();
if (!dog || !us || !trainingCat) throw new Error("Required dog/US/training taxonomy missing");

// The readable ClickBank hoplink must resolve into the live quiz funnel. This is
// the vendor-activity check that failed for inactive sellers such as meccameg.
const hop = await fetch(AFFILIATE_URL, { redirect: "manual" });
const hopLocation = hop.headers.get("location") ?? "";
if (!(hop.status >= 300 && hop.status < 400) || !hopLocation.includes("mydogplanquiz.com")) {
  throw new Error(`ClickBank hoplink verification failed: ${hop.status} ${hopLocation}`);
}
console.log(`hoplink verified: ${hop.status} -> ${hopLocation}`);

// ---------- network / merchant / program ----------
let { data: clickbankNet } = await sb.from("affiliate_networks").select("id").eq("key", "clickbank").maybeSingle();
if (!clickbankNet) {
  const { data, error } = await sb.from("affiliate_networks").insert({
    key: "clickbank",
    name: "ClickBank",
    network_type: "clickbank",
    website_url: "https://www.clickbank.com/",
    status: "approved",
    notes: "Owner ClickBank account active; affiliate nickname milospets verified through live hoplinks.",
  }).select("id").single();
  if (error) throw new Error(`affiliate_networks clickbank: ${error.message}`);
  clickbankNet = data;
} else {
  await sb.from("affiliate_networks").update({
    status: "approved",
    notes: "Owner ClickBank account active; affiliate nickname milospets verified through live hoplinks.",
  }).eq("id", clickbankNet.id);
}

const merchantNotes = "My Dog Plan Quiz / My Dog Plan. ClickBank vendor dogplanqz. Romania-listed digital-training seller offering a quiz-personalized 21-day force-free dog behavior plan. Official pages disclose a Romanian business address, ClickBank retailer relationship, 60-day refund window, educational-use disclaimer, and severe-aggression escalation warning. No named trainer, veterinarian, or credentialled author is disclosed.";
let { data: merchant } = await sb.from("merchants").select("id").eq("slug", "my-dog-plan").maybeSingle();
if (!merchant) {
  const { data, error } = await sb.from("merchants").insert({
    slug: "my-dog-plan",
    name: "My Dog Plan",
    website_url: OFFICIAL_URL,
    status: "discovered",
    notes: merchantNotes,
  }).select("id").single();
  if (error) throw new Error(`merchant: ${error.message}`);
  merchant = data;
} else {
  await sb.from("merchants").update({ website_url: OFFICIAL_URL, notes: merchantNotes }).eq("id", merchant.id);
}

let { data: program } = await sb.from("affiliate_programs").select("id")
  .eq("merchant_id", merchant.id).eq("key", "my-dog-plan-quiz-clickbank").maybeSingle();
if (!program) {
  const { data, error } = await sb.from("affiliate_programs").insert({
    merchant_id: merchant.id,
    key: "my-dog-plan-quiz-clickbank",
    name: "My Dog Plan Quiz (ClickBank)",
    network_id: clickbankNet.id,
    status: "draft",
    partner_status: "discovered",
  }).select("id").single();
  if (error) throw new Error(`program: ${error.message}`);
  program = data;
}
await sb.from("affiliate_programs").update({
  network_id: clickbankNet.id,
  commission_model: "percent",
  commission_amount: 60,
  commission_currency: "USD",
  cookie_duration_days: null,
  payout_terms: "Official affiliate page advertises 60% on the $29 frontend plan and 60% on the optional $9.95 checkout order bump (about $17.40 on the base plan before ClickBank validation/refunds). Cookie duration is not product-specifically disclosed; tracking is subject to ClickBank rules.",
  refund_reversal_terms: "60-day money-back guarantee administered by ClickBank; refunds revoke digital access and normally reverse unpaid/validated commissions under ClickBank rules.",
  deep_linking_allowed: false,
  terms_source: "Official affiliate page, terms, refund policy, and live hoplink test verified 2026-12-30.",
  terms_last_verified_at: `${RETRIEVED}T00:00:00Z`,
  approval_date: RETRIEVED,
}).eq("id", program.id);
await sb.from("affiliate_program_markets").upsert(
  { program_id: program.id, market_id: us.id, is_active: true },
  { onConflict: "program_id,market_id" },
);
await rpc("set_partner_status", { p_kind: "merchant", p_id: merchant.id, p_status: "approved" });
await rpc("set_partner_status", { p_kind: "program", p_id: program.id, p_status: "approved" });
await rpc("set_program_status", { p_program_id: program.id, p_status: "active" });
console.log("merchant/program approved + active");

let { data: brand } = await sb.from("brands").select("id").eq("slug", "my-dog-plan").maybeSingle();
if (!brand) {
  const { data, error } = await sb.from("brands").insert({
    slug: "my-dog-plan",
    name: "My Dog Plan",
    official_url: OFFICIAL_URL,
    description: "Digital dog-training seller behind My Dog Plan Quiz, a quiz-personalized 21-day behavior and enrichment plan sold through ClickBank.",
  }).select("id").single();
  if (error) throw new Error(`brand: ${error.message}`);
  brand = data;
}
await sb.from("brand_markets").upsert(
  { brand_id: brand.id, market_id: us.id, is_active: true },
  { onConflict: "brand_id,market_id" },
);

// ---------- product ----------
const productName = "My Dog Plan Quiz — Personalized 21-Day Dog Training Plan";
const shortDesc = "Quiz-personalized digital 21-day dog behavior and training plan using force-free enrichment, calming routines, and short daily exercises. $29 when checked, sold through ClickBank with a 60-day refund window.";
let { data: product } = await sb.from("products").select("id").eq("slug", SLUG).maybeSingle();
if (!product) {
  const { data, error } = await sb.from("products").insert({
    slug: SLUG,
    name: productName,
    brand_id: brand.id,
    pet_type_id: dog.id,
    product_type: "digital",
    lifecycle_status: "draft",
    editorial_status: "draft",
    research_status: "not_started",
    safety_review_status: "not_started",
    official_url: OFFICIAL_URL,
    short_description: shortDesc,
    summary: shortDesc,
    description: shortDesc,
    manufacturer_ref: "Personalized 21-Day Dog Behavior & Training Plan / ClickBank vendor dogplanqz",
  }).select("id").single();
  if (error) throw new Error(`product: ${error.message}`);
  product = data;
} else {
  await sb.from("products").update({
    name: productName,
    brand_id: brand.id,
    pet_type_id: dog.id,
    product_type: "digital",
    official_url: OFFICIAL_URL,
    short_description: shortDesc,
    summary: shortDesc,
    description: shortDesc,
    manufacturer_ref: "Personalized 21-Day Dog Behavior & Training Plan / ClickBank vendor dogplanqz",
  }).eq("id", product.id);
}
await sb.from("product_categories").upsert(
  { product_id: product.id, category_id: trainingCat.id, is_primary: true },
  { onConflict: "product_id,category_id" },
);

// ---------- official image ----------
const imgPath = `products/my-dog-plan/${SLUG}.png`;
const { data: mediaDup } = await sb.from("product_media").select("id")
  .eq("product_id", product.id).eq("storage_path", imgPath).maybeSingle();
if (!mediaDup) {
  const img = await fetch(IMAGE_URL);
  if (!img.ok) throw new Error(`official image fetch failed: ${img.status}`);
  const buf = Buffer.from(await img.arrayBuffer());
  const up = await sb.storage.from("brand-assets").upload(imgPath, buf, { contentType: "image/png", upsert: true });
  if (up.error) throw new Error(`image upload: ${up.error.message}`);
  const { error } = await sb.from("product_media").insert({
    product_id: product.id,
    storage_bucket: "brand-assets",
    storage_path: imgPath,
    kind: "image",
    alt_text: "My Dog Plan Quiz personalized 21-day dog training plan bundle — official product image",
    source: "manufacturer",
    owner: "My Dog Plan",
    license: "manufacturer website — affiliate promotional use",
    permitted_usage: "milospetworld.com editorial catalogue",
    attribution: "My Dog Plan",
    approval_status: "approved",
    sort_order: 0,
  });
  if (error) throw new Error(`product_media: ${error.message}`);
  console.log("official product image uploaded");
}

// ---------- offer ----------
const verification = `Readable ClickBank hoplink for affiliate ${AFFILIATE_NICKNAME}, vendor ${VENDOR}, verified ${RETRIEVED}: ${hop.status} redirect to ${hopLocation}. Landing page loads the ClickBank direct-tracking script with vendor ${VENDOR}. Price displayed as $29; optional $9.95 order bump disclosed on the affiliate page; 60-day ClickBank refund policy disclosed.`;
const { data: offerDup } = await sb.from("product_offers").select("id")
  .eq("product_id", product.id).eq("program_id", program.id).maybeSingle();
const offerFields = {
  price_currency: "USD",
  price_amount_minor: 2900,
  price_display_eligibility: "allowed",
  availability: "in_stock",
  affiliate_url: AFFILIATE_URL,
  deep_link_url: OFFICIAL_URL,
  is_affiliate_eligible: true,
  last_verified_at: `${RETRIEVED}T00:00:00Z`,
  verification_source: verification,
};
if (!offerDup) {
  const { error } = await sb.from("product_offers").insert({
    product_id: product.id,
    merchant_id: merchant.id,
    program_id: program.id,
    market_id: us.id,
    offer_status: "draft",
    ...offerFields,
  });
  if (error) throw new Error(`offer: ${error.message}`);
} else {
  await sb.from("product_offers").update({ offer_status: "draft", ...offerFields }).eq("id", offerDup.id);
}

// ---------- evidence ----------
const manufacturerSource = await sourceFor({
  name: "My Dog Plan Quiz — official sales and quiz funnel",
  url: OFFICIAL_URL,
  publisher: "My Dog Plan",
  source_type: "manufacturer",
  notes: `Retrieved ${RETRIEVED}. Official page states 15-question quiz, five behavior archetypes, 21-day personalized plan, 5-to-10-minute daily exercises, positive reinforcement/operant conditioning/decompression/enrichment positioning, $29 price, optional support/updates, severe-aggression escalation warning, ClickBank checkout, and 60-day guarantee.`,
  permission: "facts/specs for editorial review; manufacturer image used for affiliate product representation",
});
const refundSource = await sourceFor({
  name: "My Dog Plan Quiz — official refund policy",
  url: "https://mydogplanquiz.com/refunds",
  publisher: "My Dog Plan",
  source_type: "manufacturer",
  notes: `Retrieved ${RETRIEVED}. States 60-day money-back guarantee administered by ClickBank, refund routing through the seller or ClickBank, digital-license revocation after refund, support email, and Romanian business address.`,
  permission: "facts for editorial review",
});
const affiliateSource = await sourceFor({
  name: "My Dog Plan Quiz — official affiliate program page",
  url: "https://mydogplanquiz.com/affiliates",
  publisher: "My Dog Plan",
  source_type: "manufacturer",
  notes: `Retrieved ${RETRIEVED}. States 60% commission on the $29 frontend and $9.95 order bump, vendor dogplanqz, live ClickBank hoplink format, tracking subject to ClickBank rules, FTC disclosure requirements, and prohibition of deceptive veterinarian-approval claims.`,
  permission: "facts for editorial review",
});
const avsabSource = await sourceFor({
  name: "AVSAB Position Statement on Humane Dog Training",
  url: AVSAB_URL,
  publisher: "American Veterinary Society of Animal Behavior",
  notes: `Retrieved ${RETRIEVED}. AVSAB recommends reward-based training for all canine training and behavior modification and states that aversive methods should not be used; serious aggression, anxiety, and fear may require professional behavior care and sometimes medication.`,
});
const plosSource = await sourceFor({
  name: "Vieira de Castro et al. — training method and companion-dog welfare",
  url: PLOS_URL,
  publisher: "PLOS ONE / PubMed Central",
  notes: `Retrieved ${RETRIEVED}. 2020 study of 92 companion dogs found aversive-based school dogs showed more stress-related behaviors, more tense behavioral states, higher post-training cortisol increases, and more pessimistic cognitive bias than reward-based school dogs. Supports preferring force-free programs but does not validate this specific product.`,
});

const evidenceRefs = [
  {
    evidence_id: await addEvidence(product.id, manufacturerSource, "manufacturer_page", OFFICIAL_URL,
      "Official product/funnel facts: quiz format, 21-day plan, force-free positioning, $29 price, included materials, support/update claims, medical and severe-behavior disclaimers."),
    citation_label: "Official product page — contents, methods, price, and disclaimers",
  },
  {
    evidence_id: await addEvidence(product.id, refundSource, "manufacturer_page", "https://mydogplanquiz.com/refunds",
      "Official refund policy: 60-day guarantee administered by ClickBank, digital access ends after refund, seller support and Romanian address."),
    citation_label: "Official refund policy — 60-day ClickBank guarantee",
  },
  {
    evidence_id: await addEvidence(product.id, affiliateSource, "manufacturer_page", "https://mydogplanquiz.com/affiliates",
      "Official affiliate terms: 60% commission on frontend and order bump, vendor dogplanqz, ClickBank tracking, advertising compliance requirements."),
    citation_label: "Official affiliate terms — commission and checkout structure",
  },
  {
    evidence_id: await addEvidence(product.id, avsabSource, "study", AVSAB_URL,
      "Independent professional-position context favoring reward-based methods and warning against aversives; also supports escalation for serious behavior cases."),
    citation_label: "AVSAB — humane reward-based dog training position",
  },
  {
    evidence_id: await addEvidence(product.id, plosSource, "study", PLOS_URL,
      "Independent welfare research comparing reward-based and aversive-based training schools; supports force-free method preference but does not test My Dog Plan Quiz."),
    citation_label: "PLOS ONE study — aversive methods and dog welfare",
  },
];

// ---------- assessment content ----------
const body = `## What it is

My Dog Plan Quiz is a digital dog-training funnel built around a 15-question behavior quiz. The seller says the quiz sorts a dog into one of five broad behavior archetypes and then generates a personalized 21-day plan around the dog's age, breed group, energy, home routine, and the owner's main concern. The paid package is positioned for everyday issues such as whining when left alone, destructive chewing, leash pulling, jumping, barking, and unreliable recall.

The advertised front-end price is $29. The seller says the package includes a printable 21-day calendar of 5-to-10-minute exercises, a behavior-archetype report, enrichment and scent-work games, tracking sheets, calm-zone and settle-mat setup guides, a socialization workbook, 30 days of email support, and lifetime program updates. A separate $9.95 tracker/enrichment order bump may be offered at checkout; it is optional and should not be treated as required.

## What the evidence supports

The strongest point in favor of this offer is its stated training philosophy. The sales page explicitly describes force-free methods, positive reinforcement, operant conditioning, decompression, and enrichment. That positioning is consistent with the American Veterinary Society of Animal Behavior's recommendation that reward-based methods be used for dog training and with research showing worse welfare indicators in dogs trained with aversive-heavy methods. The product also correctly warns that severe aggression, severe separation anxiety, self-harming behavior, or medical concerns need in-person veterinary or behavior-professional help.

The commercial terms are unusually clear for a ClickBank funnel. ClickBank is identified as retailer, the price is displayed before checkout, the refund policy explains the 60-day guarantee and how to request it, access ends after refund, and the privacy/terms pages provide a support email and a Romanian business address. The site itself loads ClickBank's direct-attribution script for vendor dogplanqz, and our live hoplink resolved correctly into the official funnel on 2026-12-30.

## Honest limitations

This is not a proven clinical behavior program. No named trainer, veterinarian, veterinary behaviorist, or credentialled author is disclosed on the public pages, and we did not purchase or inspect the member-area curriculum. "Personalized" should therefore be read conservatively: the quiz may produce useful template selection, but there is no public evidence that it performs a professional-level diagnosis or adapts beyond the five archetypes.

There are also small funnel inconsistencies. The customer-facing product is a 21-day plan, while parts of the affiliate page navigation refer to a "30-Day Plan". Treat 21 days as the current customer offer and confirm the checkout contents before buying. As with most quiz funnels, the free result requires an email address and leads into a paid offer.

## Who it's for

This can be a reasonable low-cost experiment for an owner dealing with mild, non-dangerous manners or enrichment problems who wants short daily structure and is comfortable learning without live instructor feedback. It is not appropriate as the primary response to aggression, bite risk, severe separation distress, panic, self-injury, sudden behavior change, or any problem with a possible medical cause. Those cases need a veterinarian and, where appropriate, a credentialed behavior professional.

## Safety notes

Use only reward-based, low-stress exercises. Stop if the dog becomes fearful, frustrated, or over-aroused, and do not use punishment, flooding, prong collars, choke chains, shock collars, or physical force. Dogs with pain, sensory decline, sudden behavior change, aggression, bite history, severe anxiety, or self-harming behavior need veterinary assessment before starting any self-guided plan.

RECALL: digital product — no physical goods, recall check not applicable.`;

const summary = "A low-cost, force-free digital 21-day training plan with clear ClickBank refund terms. Potentially useful for mild everyday manners and enrichment, but the lack of a named credentialed author and unproven quiz personalization mean it should be used cautiously and never for aggression or severe anxiety.";
const aSlug = `assessment-${SLUG}`;
const { data: existingItem } = await sb.from("content_items").select("id")
  .eq("kind", "product_assessment").eq("slug", aSlug).maybeSingle();
if (!existingItem) {
  const { data: item, error: itemErr } = await sb.from("content_items").insert({
    kind: "product_assessment",
    slug: aSlug,
    title: "My Dog Plan Quiz — Milo's Assessment",
    excerpt: summary,
    workflow_status: "draft",
    pet_type_id: dog.id,
    primary_category_id: trainingCat.id,
    ai_assisted: true,
    ai_notes: `ClickBank addition ${RETRIEVED}: official product, refund, affiliate, terms, and direct-tracking integration checked; live hoplink verified; AVSAB/PLOS method context reviewed. No purchase or member-area access; absence of named trainer and unproven personalization explicitly disclosed.`,
  }).select("id").single();
  if (itemErr) throw new Error(`content_items: ${itemErr.message}`);
  const { data: version, error: versionErr } = await sb.from("content_versions").insert({
    content_item_id: item.id,
    version_number: 1,
    title: "My Dog Plan Quiz — Milo's Assessment",
    excerpt: summary,
    body_markdown: body,
    status: "draft",
  }).select("id").single();
  if (versionErr) throw new Error(`content_versions: ${versionErr.message}`);
  await sb.from("content_products").insert({ content_version_id: version.id, product_id: product.id, role: "subject" });
  for (const citation of evidenceRefs) {
    const { error } = await sb.from("content_citations").insert({ content_version_id: version.id, ...citation });
    if (error) throw new Error(`content_citations: ${error.message}`);
  }
  const { error: profileErr } = await sb.from("product_assessment_profiles").insert({
    content_version_id: version.id,
    verdict: "recommended_with_caveats",
    assessment_summary: summary,
    key_benefits: [
      { text: "Force-free, positive-reinforcement positioning aligns with veterinary behavior guidance", basis: "research" },
      { text: "Short 5-to-10-minute daily structure is realistic for busy owners", basis: "manufacturer" },
      { text: "Clear $29 front-end price, optional order bump, ClickBank checkout, and 60-day refund policy", basis: "manufacturer" },
      { text: "Seller explicitly excludes severe aggression and medical/severe anxiety cases rather than overpromising", basis: "manufacturer" },
    ],
    trade_offs: [
      { text: "No named trainer, veterinarian, or credentialled author is disclosed", basis: "interpretation" },
      { text: "Member-area curriculum was not purchased or independently inspected", basis: "interpretation" },
      { text: "Quiz-based personalization is unproven and may be template selection across five broad archetypes", basis: "interpretation" },
      { text: "No live instructor feedback or individualized professional assessment", basis: "interpretation" },
      { text: "Some affiliate-page copy inconsistently refers to a 30-day plan while the customer offer is 21 days", basis: "interpretation" },
    ],
    best_suited_for: [
      "Owners of dogs with mild, non-dangerous manners, boredom, leash-manners, or enrichment problems who want a low-cost structured digital plan and understand that no live professional feedback is included.",
    ],
    important_considerations: [
      "Confirm the checkout shows the $29 21-day plan and treat any $9.95 tracker/enrichment bump as optional.",
      "The free quiz requires an email address and leads into a paid offer.",
      "Use the 60-day ClickBank refund window if the materials are generic, inaccurate, or not useful.",
      "Choose a named-trainer or instructor-feedback program instead if you need higher-confidence instruction.",
    ],
    safety_notes: [
      "Not for aggression, bite risk, severe separation anxiety, panic, self-injury, sudden behavior change, or possible medical causes. Use reward-based methods only and involve a veterinarian or credentialed behavior professional for serious cases.",
    ],
    evidence_confidence: "limited",
  });
  if (profileErr) throw new Error(`assessment profile: ${profileErr.message}`);
  console.log("assessment drafted");
}

// ---------- publish through gated workflow ----------
await rpc("set_product_lifecycle_status", { p_product_id: product.id, p_status: "active" });
await rpc("set_product_safety_status", { p_product_id: product.id, p_status: "cleared" });
await rpc("set_product_editorial_status", { p_product_id: product.id, p_status: "approved" });

const { data: rubric } = await sb.from("scoring_rubrics").select("id,version")
  .eq("key", "digital-training-editorial").single();
const { data: existingAssessment } = await sb.from("editorial_assessments").select("id")
  .eq("product_id", product.id).eq("status", "complete").maybeSingle();
if (!existingAssessment && rubric) {
  const { error } = await sb.from("editorial_assessments").insert({
    product_id: product.id,
    rubric_id: rubric.id,
    rubric_version: rubric.version,
    status: "complete",
    evidence_sufficient: true,
    assessed_by: null,
    assessed_at: new Date().toISOString(),
    notes: "Published under explicit owner instruction after live ClickBank vendor/hoplink verification. Method evidence supports force-free training generally, but product-specific efficacy is unproven; lack of named credentials, no member-area inspection, and severe-case exclusions are disclosed. No hands-on testing claimed.",
  });
  if (error) throw new Error(`editorial_assessments: ${error.message}`);
}

const { data: item } = await sb.from("content_items").select("id")
  .eq("kind", "product_assessment").eq("slug", aSlug).single();
const { data: version } = await sb.from("content_versions").select("id,status,submitted_for_review_at")
  .eq("content_item_id", item.id).order("version_number", { ascending: false }).limit(1).single();
if (!version.submitted_for_review_at) await rpc("submit_content_version", { p_version_id: version.id });
if (version.status !== "approved" && version.status !== "published") {
  await approveVersion(version, "Approved via ClickBank publication run under explicit owner instruction. Live hoplink and official terms verified; conservative caveats cover unnamed authorship, lack of member-area inspection, unproven personalization, and severe behavior exclusions.");
}
if (version.status !== "published") {
  await rpc("publish_content_item", { p_item_id: item.id, p_version_id: version.id });
}
await rpc("publish_product", { p_product_id: product.id });

const { data: offers } = await sb.from("product_offers").select("id,offer_status")
  .eq("product_id", product.id).eq("program_id", program.id);
for (const offer of offers ?? []) {
  if (offer.offer_status !== "active") await rpc("set_offer_status", { p_offer_id: offer.id, p_status: "active" });
}

const { data: finalOffer } = await sb.from("product_offers").select("id,offer_status,affiliate_url")
  .eq("product_id", product.id).eq("program_id", program.id).single();
console.log(`${SLUG}: PUBLISHED + offer active`);
console.log(`product_id=${product.id}`);
console.log(`offer_id=${finalOffer.id}`);
console.log(`go_url=https://milospetworld.com/go/${finalOffer.id}`);
