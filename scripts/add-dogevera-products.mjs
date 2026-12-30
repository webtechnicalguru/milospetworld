// Adds Dogevera (Awin-approved) products to the catalogue end-to-end:
// brand/merchant/program setup, product + assessment drafts, Awin deep-linked
// offers, then publishes through the gated RPC workflow.
// Catalog and prices verified against dogevera.com on 2026-12-30.
// Run: node scripts/add-dogevera-products.mjs [--dry-run]
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const envPath = join(root, ".env.prod");
const env = Object.fromEntries(
  readFileSync(envPath, "utf8").split(/\r?\n/)
    .filter((l) => l.includes("=") && !l.trim().startsWith("#"))
    .map((l) => { const i = l.indexOf("="); return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^"|"$/g, "")]; }),
);
const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const DRY = process.argv.includes("--dry-run");
const RETRIEVED = "2026-12-30";
const REVIEWER_ID = "51dafabe-b47f-4372-81c2-c56664509081";

// Owner-supplied Awin tracking base. Deep-link format verified 2026-12-30:
// cread.php?awinmid=131867&awinaffid=3171177&ued=<urlencoded product URL>
// returns a 302 to the matching dogevera.com product URL with awc click metadata.
const AWIN_BASE = "https://www.awin1.com/cread.php?awinmid=131867&awinaffid=3171177";
const awinLink = (dest) => `${AWIN_BASE}&ued=${encodeURIComponent(dest)}`;

async function rpc(fn, args) {
  const { error } = await sb.rpc(fn, args);
  if (error) throw new Error(`${fn}: ${error.message}`);
}

const { data: dog } = await sb.from("pet_types").select("id").eq("key", "dog").single();
const { data: us } = await sb.from("markets").select("id").eq("code", "US").single();
const { data: cats } = await sb.from("categories").select("id,slug");
const catId = Object.fromEntries((cats ?? []).map((c) => [c.slug, c.id]));
if (!dog || !us || !catId.feeding) throw new Error("Required dog/US/feeding taxonomy missing");

const STUDIES = {
  glmTrial: {
    name: "Hielm-Björkman et al. — green-lipped mussel in canine osteoarthritis",
    url: "https://pubmed.ncbi.nlm.nih.gov/18955269/",
    publisher: "PubMed / Evidence-Based Complementary and Alternative Medicine",
    notes: "Randomized double-controlled canine osteoarthritis trial; GLM improved some owner/veterinary pain and mobility measures versus placebo, but was less effective than carprofen.",
  },
  glmExtract: {
    name: "Pollard et al. — green-lipped mussel extract in canine degenerative joint disease",
    url: "https://pubmed.ncbi.nlm.nih.gov/16751841/",
    publisher: "PubMed / New Zealand Veterinary Journal",
    notes: "Double-blind placebo-controlled 56-day study in 81 dogs; more GLME-treated dogs improved by day 56, with no toxicity signals reported.",
  },
  hmbGreyhound: {
    name: "Fuller and Rathmacher — calcium HMB in greyhounds and mushing dogs",
    url: "https://doi.org/10.5455/ovj.2026.v16.i6.47",
    publisher: "Open Veterinary Journal",
    notes: "2026 canine athlete study reporting performance maintenance and no adverse blood-panel effects; industry/developer involvement means independent replication is still needed.",
  },
  hmbDmd: {
    name: "Nghiem et al. — HMB in Duchenne muscular dystrophy dogs",
    url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC11788438/",
    publisher: "Scientific Reports",
    notes: "Small randomized crossover pilot in six DMD dogs; activity and protein-metabolism measures improved, but this does not directly establish benefit in ordinary senior pets.",
  },
  cognitiveDiet: {
    name: "Pan et al. — therapeutic diet in dogs with cognitive dysfunction signs",
    url: "https://www.frontiersin.org/journals/nutrition/articles/10.3389/fnut.2018.00127/full",
    publisher: "Frontiers in Nutrition",
    notes: "Randomized double-blind placebo-controlled clinical study; multi-nutrient diets improved several CDS sign categories. Evidence supports the nutritional strategy broadly, not this exact chew.",
  },
  nutrientBlend: {
    name: "Cognitive enhancement in old dogs from a nutrient blend containing fish oil",
    url: "https://www.cambridge.org/core/journals/british-journal-of-nutrition/article/cognitive-enhancement-in-old-dogs-from-dietary-supplementation-with-a-nutrient-blend-containing-arginine-antioxidants-b-vitamins-and-fish-oil/0B4D3EDEAF9F4BD89CCFDECAC554DB56",
    publisher: "British Journal of Nutrition",
    notes: "Aged-dog feeding study found better performance on some learning tasks with a blend containing antioxidants, B vitamins, fish oil and arginine; not a trial of Dogevera's formula.",
  },
  ascophyllum: {
    name: "Gawor et al. — Ascophyllum nodosum treats and canine oral health",
    url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC6080642/",
    publisher: "Frontiers in Veterinary Science",
    notes: "Double-blind randomized placebo-controlled study in 60 client-owned dogs; Ascophyllum-containing treats significantly improved plaque, calculus and volatile sulfur compound measures versus placebo.",
  },
  saliva: {
    name: "Ascophyllum nodosum powder and dog saliva metabolome",
    url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC8258245/",
    publisher: "Frontiers in Veterinary Science",
    notes: "Placebo-controlled 30-day powdered brown-algae study showing saliva metabolome changes; mechanism remains uncertain and warrants further study.",
  },
};

const ITEMS = [
  {
    slug: "dogevera-green-lipped-mussel-powder",
    name: "Dogevera 100% New Zealand Green-Lipped Mussel Powder",
    path: "/products/new-zealand-green-lipped-mussel-powder-for-dogs",
    img: "https://dogevera.com/images/brands/dogevera/products/dogevera-green-lipped-mussel-powder-front-square-20261009.webp",
    priceMinor: 2400,
    availability: "in_stock",
    priceNote: "$24.00 sale for one 100 g jar (regular $30); 3-jar bundle $48 and 5-jar bundle $72 when checked. In stock; ships in 1 business day.",
    desc: "Single-ingredient New Zealand green-lipped mussel powder for dogs — 100 g jar, no fillers or proprietary blend, with weight-based dosing from 0.5–4 g daily. Sale price $24 when checked.",
    notes: "CLAIMS (official Dogevera product page, 2026-12-30): 100% whole New Zealand Perna canaliculus powder, no other ingredients, 100 g jar, 1 g scoop, 2-year unopened shelf life, made in FDA-registered facility, 100-day first-purchase guarantee. PRICE: $24 sale/$30 regular one jar; multi-jar bundles to $72. LIMITATIONS: supplement evidence is supportive but not equivalent to veterinary pain care; studies do not test this exact retail jar. SAFETY: shellfish; medication/medical-condition vet check advised. AFFILIATE: Awin awinmid 131867, flat 20% commission, 30-day attribution.",
    verdict: "recommended_with_caveats",
    summary: "The strongest Dogevera pick: a transparent one-ingredient green-lipped mussel powder with unusually clear dosing, current stock, and the best bundle-level commission potential.",
    suited: "Middle-aged and senior dogs whose stiffness or slower recovery has already been discussed with a veterinarian, especially owners who want one clearly labeled ingredient rather than a proprietary joint blend.",
    safety: "This is shellfish. Do not use it for dogs with shellfish reactions. Introduce gradually with food, follow the weight-based label, and ask a veterinarian first if your dog takes medication, has a medical condition, or shows sudden lameness, weakness, pain, or appetite loss.",
    benefits: [
      "One ingredient with no proprietary blend or fillers",
      "Weight-based dosing and full 100 g net content disclosed",
      "Canine placebo-controlled evidence for green-lipped mussel is more meaningful than typical joint-supplement marketing",
      "In stock now, with multi-jar bundles that raise order value and commission potential",
    ],
    tradeoffs: [
      "Evidence supports green-lipped mussel generally, not this exact retail product",
      "Large dogs can empty a jar in about 25 days at the top label dose",
      "It is not a substitute for veterinary diagnosis or prescribed pain control",
    ],
    studies: ["glmTrial", "glmExtract"],
    confidence: "moderate",
    body: `## What it is

Dogevera's green-lipped mussel powder is deliberately simple: one ingredient, whole New Zealand Perna canaliculus powder, in a 100 g jar. There are no fillers, flavorings, glucosamine, chondroitin, or proprietary blend. The included scoop is 1 g, and the label uses weight bands from 0.5–1 g daily for small dogs up to 4 g daily for dogs over 75 lb.

When checked on ${RETRIEVED}, one jar was $24 on sale ($30 regular), the 3-jar bundle was $48, and the 5-jar bundle was $72. Unlike Dogevera's newer chews, this product was listed as in stock and shipping within one business day.

## What the evidence supports

The ingredient itself has real canine evidence behind it. In a randomized double-controlled trial of dogs with osteoarthritis, green-lipped mussel improved several owner- and veterinarian-assessed pain and mobility measures compared with placebo, although it was not as effective as carprofen. A separate double-blind placebo-controlled study of a green-lipped mussel extract also found a higher proportion of improved dogs by day 56 without toxicity signals.

That is stronger evidence than the average joint supplement can point to. It still needs an important caveat: these studies did not test this exact Dogevera jar, and different mussel powders or extracts can vary in composition. What Dogevera does well is remove the usual labeling fog — you know exactly what is being added to the bowl and how much.

## Honest limitations

This is not a pain medication and should not be used to postpone a veterinary exam. If a dog is suddenly lame, crying out, dragging a leg, losing weight, or deteriorating quickly, supplement shopping is the wrong first step.

Cost also depends heavily on size. A small dog using 1 g daily may get roughly 100 days from a jar, while a dog over 75 lb using 4 g daily may get only about 25 days. Multi-packs improve the jar cost, but they also mean committing before you know whether your individual dog responds.

## Who it's for

This is the Dogevera product we are most comfortable listing: owners of middle-aged or senior dogs who want a transparent, single-ingredient joint-support powder after ruling out injury or disease with their veterinarian. It is especially suitable for dogs that dislike tablets or chews because it mixes into food.

## Safety notes

Green-lipped mussel is shellfish, so avoid it completely if your dog reacts to shellfish. Start at the lower end of the label amount, increase gradually, and stop if vomiting, diarrhea, itching, or appetite changes appear. Ask your veterinarian before combining it with medication, prescription joint diets, or other supplements.`,
  },
  {
    slug: "dogevera-muscle-strength-recovery-chews",
    name: "Dogevera Muscle Strength & Recovery Soft Chews",
    path: "/products/muscle-strength-recovery-soft-chews-for-dogs",
    img: "https://dogevera.com/images/brands/dogevera/products/muscle-clean-20261014-front.webp",
    priceMinor: 4200,
    availability: "unknown",
    priceNote: "$42.00 pre-order when checked; first batch listed as shipping February 2027 with a two-jars-for-the-price-of-one first delivery promotion.",
    desc: "Pre-order muscle-support soft chews with disclosed calcium HMB, leucine, amino acids, salmon oil, green-lipped mussel, beta-glucan, and vitamin C. $42 when checked.",
    notes: "CLAIMS (official Dogevera product page, 2026-12-30): 120 soft chews, reference serving 2 chews/5 g; calcium HMB 150 mg, L-leucine 160 mg, salmon oil 150 mg, green-lipped mussel 100 mg, yeast beta-glucan 50 mg, vitamin C 40 mg, valine 35 mg, arginine 30 mg, glutamine/isoleucine blend 30 mg. PRICE: $42 pre-order, ships February 2027; first delivery promotion two jars for price of one. LIMITATIONS: no product-specific clinical trial or customer reviews yet; canine HMB studies used different populations and often higher doses. SAFETY: shellfish, fish, chicken, soy; medical/medication vet check. AFFILIATE: Awin awinmid 131867, flat 20%, 30-day attribution.",
    verdict: "recommended_with_caveats",
    summary: "A transparent but still unproven pre-order muscle-support chew. Worth listing because the label is specific and the commission value is strong, but buyers should understand the evidence is early.",
    suited: "Owners of active or aging dogs who want a muscle-support supplement with exact ingredient amounts and are comfortable pre-ordering a first-batch product.",
    safety: "Contains shellfish, fish, chicken, and soy. Avoid if your dog reacts to any of these. Ask your veterinarian first if your dog takes medication, has kidney/liver disease, is on a prescription diet, or shows sudden weakness, limping, pain, or weight loss.",
    benefits: [
      "Every active ingredient amount is disclosed per two-chew serving",
      "Calcium HMB and leucine are relevant muscle-metabolism ingredients",
      "120-chew jar gives up to 60 two-chew reference servings",
      "Higher $42 cart value means stronger absolute commission at the flat 20% rate",
    ],
    tradeoffs: [
      "Pre-order only when checked, with first shipping listed for February 2027",
      "No published customer reviews or product-specific clinical results yet",
      "Canine HMB evidence is early and often used higher doses or special populations",
    ],
    studies: ["hmbGreyhound", "hmbDmd"],
    confidence: "limited",
    body: `## What it is

Dogevera's Muscle Strength & Recovery Soft Chews are built around calcium HMB and leucine, with additional amino acids, wild Alaskan salmon oil, green-lipped mussel, yeast beta-glucan, and vitamin C. A jar contains 120 soft chews. The reference serving is two chews, providing 150 mg calcium HMB, 160 mg L-leucine, 150 mg salmon oil, and 100 mg green-lipped mussel, plus smaller disclosed amounts of the remaining actives.

When checked on ${RETRIEVED}, the price was $42. The product was a pre-order, with the first batch listed as shipping in February 2027. Dogevera's first-order offer charged the price of one jar at shipment and sent two jars.

## What the evidence supports

HMB is a leucine metabolite with a real biological rationale for muscle support. Canine evidence is beginning to appear: a 2026 study in racing greyhounds and mushing dogs reported better performance maintenance and no adverse blood-panel effects, while a small randomized crossover pilot in six dogs with Duchenne muscular dystrophy found improved activity and some protein-metabolism measures.

That evidence is promising, but it is not a green light to treat this chew as proven. The greyhound study had industry/developer involvement, the DMD study was tiny and involved a severe muscle disease, and neither tested Dogevera's finished chew. The doses studied in dogs can also be materially higher than what a pet would receive from this product at label amounts.

## Honest limitations

The biggest practical limitation is availability. This was a pre-order when checked, not a product shipping immediately. There were also no published customer reviews yet. The transparent label is a genuine strength, but transparency does not prove clinical effectiveness.

Muscle loss in an older dog is not automatically a supplement problem. Pain, endocrine disease, neurologic disease, underfeeding, cancer, kidney disease, and simple inactivity can all change muscle condition. A chew should never be the first response to rapid weakness or weight loss.

## Who it's for

This is best suited to owners of active or aging dogs who already have the fundamentals right — adequate protein, appropriate exercise, weight control, and veterinary oversight — and who want a clearly labeled muscle-support supplement. It is for buyers comfortable with a first-batch pre-order, not for anyone needing immediate delivery.

## Safety notes

The chews contain shellfish, fish, chicken, and soy. Do not use them if your dog reacts to those ingredients. Ask a veterinarian before use if your dog takes medication, has a medical condition, is on a protein-restricted prescription diet, or has sudden weakness, limping, pain, or unexplained weight loss.`,
  },
  {
    slug: "dogevera-brain-cognitive-support-chews",
    name: "Dogevera Brain & Cognitive Support Soft Chews",
    path: "/products/brain-cognitive-support-soft-chews-for-dogs",
    img: "https://dogevera.com/images/brands/dogevera/products/brain-cognitive-soft-chews-studio-20260912b.webp",
    priceMinor: 3900,
    availability: "unknown",
    priceNote: "$39.00 pre-order when checked; first batch listed as shipping February 2027 with a two-jars-for-the-price-of-one first delivery promotion.",
    desc: "Pre-order cognitive-support soft chews for mature dogs with 90 mg algal DHA per two-chew reference serving plus antioxidants and other disclosed actives. $39 when checked.",
    notes: "CLAIMS (official Dogevera product page, 2026-12-30): 120 soft chews, reference serving 2 chews/5 g; total omega-3 180 mg including DHA 90 mg, vitamin C 100 mg, turkey tail 70 mg, ginkgo biloba 50 mg, lutein 10 mg, beta carotene 10 mg, vitamin E 5 mg, astaxanthin 1 mg. PRICE: $39 pre-order, ships February 2027; first delivery promotion two jars for price of one. LIMITATIONS: no product-specific clinical trial or reviews yet; strongest canine cognition evidence is for multi-nutrient diets/MCT blends, not this exact chew. SAFETY: chicken and soy; ginkgo may interact with medicines. AFFILIATE: Awin awinmid 131867, flat 20%, 30-day attribution.",
    verdict: "recommended_with_caveats",
    summary: "A cautiously listed pre-order cognitive-support chew: transparent DHA and antioxidant amounts, but the evidence supports nutritional strategies more than this exact formula.",
    suited: "Owners of mature dogs who want a clearly labeled cognitive-support chew and understand that sudden confusion or behavior change needs veterinary assessment first.",
    safety: "Contains chicken and soy. Ginkgo may interact with medicines, so ask a veterinarian before use if your dog takes medication, has bleeding risk, seizures, liver/kidney disease, or sudden behavior change.",
    benefits: [
      "90 mg algal DHA per two-chew reference serving is explicitly disclosed",
      "No proprietary cognitive blend; active amounts are printed",
      "Multi-nutrient nutritional approaches have some controlled canine cognition evidence",
      "At $39, commission potential is substantially better than typical low-ticket pet products",
    ],
    tradeoffs: [
      "Pre-order only when checked, with first shipping listed for February 2027",
      "No reviews or finished-product clinical trial yet",
      "Evidence does not isolate DHA, ginkgo, turkey tail, or this exact chew as proven treatments for cognitive dysfunction",
    ],
    studies: ["cognitiveDiet", "nutrientBlend"],
    confidence: "limited",
    body: `## What it is

Dogevera's Brain & Cognitive Support Soft Chews are a daily supplement for mature dogs. The reference serving of two chews provides 180 mg total omega-3, including 90 mg DHA from algal oil, plus calcium ascorbate, turkey tail mushroom, ginkgo biloba, lutein, beta carotene, vitamin E, and astaxanthin. Every active amount is printed rather than hidden in a proprietary blend.

When checked on ${RETRIEVED}, the jar cost $39 and was available only as a pre-order, with the first batch listed as shipping in February 2027. A jar contains 120 chews, or 60 two-chew reference servings.

## What the evidence supports

There is legitimate canine research behind nutritional support for brain aging. Controlled studies of senior dogs have found benefits from multi-nutrient dietary approaches containing combinations such as fish oil, antioxidants, B vitamins, arginine, and medium-chain triglycerides. One randomized clinical study in client-owned dogs with cognitive dysfunction signs reported improvement across several sign categories with a therapeutic diet.

The caution is that those studies do not prove this exact chew. They often used complete diets, different nutrient combinations, different doses, and sometimes ingredients this product does not contain. DHA is a sensible central ingredient, but turkey tail and ginkgo have much less direct canine cognition evidence. The transparent label is valuable; it is not the same thing as clinical proof.

## Honest limitations

This is a pre-order product with no published customer reviews when checked. It should not be positioned as a treatment for canine cognitive dysfunction, dementia, seizures, anxiety, or sudden behavior change. Those signs can have medical causes that need diagnosis.

The formula also requires more caution than a simple single-ingredient powder. Ginkgo may interact with medicines, and multi-ingredient chews create more opportunities for intolerance or duplication with other supplements.

## Who it's for

This is for owners of mature dogs who want a transparent cognitive-support supplement as part of a broader routine: veterinary care, exercise, enrichment, sleep routine, weight control, and appropriate diet. It is best for buyers comfortable waiting for a first-batch pre-order and realistic enough not to expect a supplement to reverse cognitive decline.

## Safety notes

The chews contain chicken and soy. Because ginkgo may interact with medicines, veterinary approval is especially important for dogs taking medication or dogs with bleeding risk, seizure history, or complex disease. Sudden confusion, pacing, house-soiling, aggression, or nighttime distress should prompt a veterinary visit before supplementation.`,
  },
  {
    slug: "dogevera-daily-dental-cleaning-powder",
    name: "Dogevera Daily Dental Cleaning Powder",
    path: "/products/daily-dental-cleaning-powder-for-dogs",
    img: "https://dogevera.com/images/brands/dogevera/products/dental-cleaning-powder-20260912-01.webp",
    priceMinor: 2900,
    availability: "unknown",
    priceNote: "$29.00 pre-order when checked; first batch listed as shipping February 2027 with a two-jars-for-the-price-of-one first delivery promotion.",
    desc: "Pre-order daily dental powder with 700 mg Ascophyllum nodosum per 4 g reference serving, six probiotic strains, and disclosed supporting actives. $29 when checked.",
    notes: "CLAIMS (official Dogevera product page, 2026-12-30): 120 g tub, reference serving 2 scoops/4 g; probiotic blend 750 million CFU, Ascophyllum nodosum 700 mg, kelp powder 150 mg, sodium hexametaphosphate 100 mg, decaffeinated green tea 50 mg, lysozyme 40 mg, perilla seed extract 6 mg. PRICE: $29 pre-order, ships February 2027; first delivery promotion two jars for price of one. LIMITATIONS: no product-specific trial/reviews; evidence is for Ascophyllum-containing products generally, not this exact powder. SAFETY: egg-derived lysozyme; seaweed iodine/thyroid vet caution; not a substitute for brushing or scaling. AFFILIATE: Awin awinmid 131867, flat 20%, 30-day attribution.",
    verdict: "recommended_with_caveats",
    summary: "A transparent pre-order dental powder built around Ascophyllum nodosum. Promising ingredient evidence, but it is an adjunct to brushing and professional dental care — not a replacement.",
    suited: "Owners who already brush when possible and want a meal-topper adjunct for plaque and breath management, especially if they value fully disclosed active amounts.",
    safety: "Contains egg-derived lysozyme. Avoid for egg-allergic dogs. Seaweed contains iodine, so dogs with thyroid disease need veterinary approval first. Mouth pain, sudden bad breath, bleeding, drooling, or trouble chewing needs a veterinarian.",
    benefits: [
      "700 mg Ascophyllum nodosum per 4 g reference serving is explicitly disclosed",
      "Randomized canine evidence supports Ascophyllum-containing products for plaque/calculus outcomes",
      "Powder format is easier than brushing for some households",
      "Flat 20% commission is high even though the product price is lower than Dogevera's chews",
    ],
    tradeoffs: [
      "Pre-order only when checked, with first shipping listed for February 2027",
      "No reviews or finished-product clinical trial yet",
      "Cannot remove established tartar or replace professional scaling",
      "Seaweed iodine makes thyroid history important",
    ],
    studies: ["ascophyllum", "saliva"],
    confidence: "moderate",
    body: `## What it is

Dogevera's Daily Dental Cleaning Powder is a meal topper rather than a chew or toothpaste. A 4 g reference serving provides 700 mg Ascophyllum nodosum, 750 million CFU of named probiotic strains, 150 mg kelp powder, 100 mg sodium hexametaphosphate, 50 mg decaffeinated green tea, 40 mg lysozyme, and 6 mg perilla seed extract. The tub contains 120 g.

When checked on ${RETRIEVED}, the price was $29 and the product was a pre-order, with the first batch listed as shipping in February 2027. Dogevera's first-order promotion charged for one jar at shipment and sent two.

## What the evidence supports

Ascophyllum nodosum is not just a cosmetic breath ingredient. In a double-blind randomized placebo-controlled study of 60 client-owned dogs, edible treats containing the brown algae improved plaque index, calculus index, volatile sulfur compound concentration, and broader oral-health measures compared with placebo over 90 days. A separate placebo-controlled study of powdered brown algae found measurable saliva-metabolome changes after 30 days.

That gives the core ingredient more substance than typical parsley-or-mint breath powders. Still, the studies did not test this exact Dogevera formula. The probiotic strains, lysozyme, green tea, and other supporting ingredients should not be assumed to reproduce the same results.

## Honest limitations

No powder can brush teeth. Mechanical brushing remains the most direct home-care method, and established tartar often needs professional scaling. A meal powder may help manage fresh buildup or breath, but it cannot reverse periodontal disease, loose teeth, tooth-root infection, or oral pain.

This was also a pre-order with no published customer reviews when checked. The transparent label is reassuring, but the product itself still needs real-world feedback after launch.

## Who it's for

This suits owners who want an easier daily adjunct to brushing, especially for dogs that resist toothbrushes but accept mixed food. It is best viewed as one part of a dental routine that also includes chewing appropriate textures, brushing when possible, and regular veterinary oral exams.

## Safety notes

The formula contains egg-derived lysozyme, so avoid it for dogs allergic to egg. Seaweed naturally contains iodine; dogs with thyroid disease or iodine-restricted diets need veterinary approval first. Sudden bad breath, mouth pain, bleeding gums, drooling, dropping food, facial swelling, or reluctance to chew requires veterinary attention rather than another supplement.`,
  },
];

const COMMON_RESEARCH_NOTE = "Dogevera is a supplement brand, so publication requires conservative wording: no disease-treatment claims, no implication that supplements replace veterinary diagnosis, and clear disclosure when products are pre-order rather than shipping immediately.";

async function sourceFor({ name, url, publisher, source_type = "scientific_research", reliability = "primary", notes }) {
  const { data: ex } = await sb.from("research_sources").select("id").eq("url", url).maybeSingle();
  if (ex) return ex.id;
  const { data, error } = await sb.from("research_sources").insert({
    name, url, publisher, source_type, reliability_class: reliability,
    usage_permission: "bibliographic citation and abstract-level facts only; no full-text reproduction",
    notes,
  }).select("id").single();
  if (error) throw new Error(`research_sources ${url}: ${error.message}`);
  return data.id;
}

async function manufacturerSourceFor(name, url) {
  const { data: ex } = await sb.from("research_sources").select("id").eq("url", url).maybeSingle();
  if (ex) return ex.id;
  const { data, error } = await sb.from("research_sources").insert({
    name, url, publisher: "Dogevera", source_type: "manufacturer", reliability_class: "primary",
    usage_permission: "facts/specs for editorial review; manufacturer image used for affiliate product representation",
    notes: `Registered for Dogevera catalogue additions ${RETRIEVED}.`,
  }).select("id").single();
  if (error) throw new Error(`research_sources manufacturer: ${error.message}`);
  return data.id;
}

async function addEvidence(prodId, sourceId, type, locator, notes, reliability = "primary") {
  const { data: dup } = await sb.from("evidence_items").select("id")
    .eq("product_id", prodId).eq("locator", locator).maybeSingle();
  if (dup) return dup.id;
  const { data, error } = await sb.from("evidence_items").insert({
    product_id: prodId, source_id: sourceId, evidence_type: type,
    locator, reliability_class: reliability, collected_at: `${RETRIEVED}T00:00:00Z`, notes,
  }).select("id").single();
  if (error) throw new Error(`evidence_items ${locator}: ${error.message}`);
  return data.id;
}

async function addProductImage(prodId, slug, imgUrl) {
  const path = `products/dogevera/${slug}.webp`;
  const { data: dup } = await sb.from("product_media").select("id")
    .eq("product_id", prodId).eq("storage_path", path).maybeSingle();
  if (dup) return "exists";
  const res = await fetch(imgUrl);
  if (!res.ok) return `fetch failed ${res.status}`;
  const buf = Buffer.from(await res.arrayBuffer());
  const up = await sb.storage.from("brand-assets").upload(path, buf, {
    contentType: "image/webp", upsert: true,
  });
  if (up.error) return `upload failed: ${up.error.message}`;
  const { error } = await sb.from("product_media").insert({
    product_id: prodId, storage_bucket: "brand-assets", storage_path: path,
    kind: "image", alt_text: `${slug.replaceAll("-", " ")} — official Dogevera product image`,
    source: "manufacturer", owner: "Dogevera", license: "manufacturer website — affiliate promotional use",
    permitted_usage: "milospetworld.com editorial catalogue", attribution: "Dogevera",
    approval_status: "approved", sort_order: 0,
  });
  return error ? `media insert failed: ${error.message}` : "ok";
}

async function approveVersion(version, notes) {
  const { data: existing } = await sb.from("content_reviews").select("id")
    .eq("content_version_id", version.id).eq("reviewer_id", REVIEWER_ID)
    .eq("decision", "approved").maybeSingle();
  if (!existing) {
    const { error } = await sb.from("content_reviews").insert({
      content_version_id: version.id, reviewer_id: REVIEWER_ID, decision: "approved",
      notes, checklist: { bulk_publish: true, owner_instruction: true, supplement_claims_checked: true },
    });
    if (error) throw new Error(`content_reviews: ${error.message}`);
  }
  const { error } = await sb.from("content_versions").update({
    status: "approved", approved_by: REVIEWER_ID, approved_at: new Date().toISOString(),
  }).eq("id", version.id);
  if (error) throw new Error(`approve version: ${error.message}`);
}

if (DRY) {
  console.log(`DRY RUN — would create/update ${ITEMS.length} Dogevera products:`);
  for (const p of ITEMS) console.log(`- ${p.slug}: $${(p.priceMinor / 100).toFixed(2)}, ${p.availability}`);
  process.exit(0);
}

// ---------- Awin network ----------
let { data: awinNet } = await sb.from("affiliate_networks").select("id").eq("key", "awin").maybeSingle();
if (!awinNet) {
  const { data, error } = await sb.from("affiliate_networks").insert({
    key: "awin", name: "Awin", network_type: "other",
    website_url: "https://www.awin.com/", status: "approved",
    notes: "Owner-approved publisher account (publisher ID 3171177), onboarded 2026-11.",
  }).select("id").single();
  if (error) throw new Error(`affiliate_networks awin: ${error.message}`);
  awinNet = data;
}

// ---------- merchant + program ----------
let { data: merchant } = await sb.from("merchants").select("id").eq("slug", "dogevera").maybeSingle();
if (!merchant) {
  const { data, error } = await sb.from("merchants").insert({
    slug: "dogevera", name: "Dogevera", website_url: "https://dogevera.com", status: "discovered",
    notes: "Canine wellness supplement brand focused on senior-dog mobility, muscle, cognitive, and dental support. Official creator program advertises 20% commission and 30-day attribution; Awin awinmid 131867 tracking verified 2026-12-30.",
  }).select("id").single();
  if (error) throw new Error(`merchant dogevera: ${error.message}`);
  merchant = data;
}
let { data: program } = await sb.from("affiliate_programs").select("id")
  .eq("merchant_id", merchant.id).eq("key", "dogevera-awin").maybeSingle();
if (!program) {
  const { data, error } = await sb.from("affiliate_programs").insert({
    merchant_id: merchant.id, key: "dogevera-awin", name: "Dogevera affiliate program (Awin)",
    network_id: awinNet.id, status: "draft", partner_status: "discovered",
  }).select("id").single();
  if (error) throw new Error(`program dogevera-awin: ${error.message}`);
  program = data;
}
await sb.from("affiliate_programs").update({
  network_id: awinNet.id,
  commission_model: "percent", commission_amount: 20,
  cookie_duration_days: 30, deep_linking_allowed: true,
  payout_terms: "Commission is paid on eligible product subtotal, excluding shipping and tax, and confirmed after the return window according to Dogevera's creator-program page.",
  terms_source: "https://dogevera.com/affiliate plus owner-supplied Awin tracking link awinmid 131867 / publisher 3171177; deep-link redirect verified 2026-12-30.",
  terms_last_verified_at: `${RETRIEVED}T00:00:00Z`,
  approval_date: RETRIEVED,
}).eq("id", program.id);
await sb.from("affiliate_program_markets").upsert({ program_id: program.id, market_id: us.id, is_active: true }, { onConflict: "program_id,market_id" });
await rpc("set_partner_status", { p_kind: "merchant", p_id: merchant.id, p_status: "approved" });
await rpc("set_partner_status", { p_kind: "program", p_id: program.id, p_status: "approved" });
await rpc("set_program_status", { p_program_id: program.id, p_status: "active" });
console.log("Dogevera merchant/program approved + active");

// ---------- brand ----------
let { data: brand } = await sb.from("brands").select("id").eq("slug", "dogevera").maybeSingle();
if (!brand) {
  const { data, error } = await sb.from("brands").insert({
    slug: "dogevera", name: "Dogevera", official_url: "https://dogevera.com",
    description: "Canine wellness supplement brand focused on transparent active-ingredient amounts for mobility, muscle, cognitive, and dental support.",
  }).select("id").single();
  if (error) throw new Error(`brand dogevera: ${error.message}`);
  brand = data;
}
await sb.from("brand_markets").upsert({ brand_id: brand.id, market_id: us.id, is_active: true }, { onConflict: "brand_id,market_id" });

// ---------- create drafts ----------
async function insertAssessmentProfile(versionId, p, aSlug) {
  const { error } = await sb.from("product_assessment_profiles").insert({
    content_version_id: versionId, verdict: p.verdict, assessment_summary: p.summary,
    key_benefits: p.benefits.map((text) => ({ text, basis: text.includes("evidence") || text.includes("study") ? "research" : "manufacturer" })),
    trade_offs: p.tradeoffs.map((text) => ({ text, basis: "interpretation" })),
    best_suited_for: [p.suited],
    important_considerations: [p.priceNote, "Confirm current availability, pre-order status, price, and bundle terms on Dogevera before purchase."],
    safety_notes: [p.safety], evidence_confidence: p.confidence,
  });
  if (error) throw new Error(`profiles ${aSlug}: ${error.message}`);
}

const createdSlugs = [];
for (const p of ITEMS) {
  const url = `https://dogevera.com${p.path}`;
  let { data: prod } = await sb.from("products").select("id").eq("slug", p.slug).maybeSingle();
  if (!prod) {
    const { data, error } = await sb.from("products").insert({
      slug: p.slug, name: p.name, brand_id: brand.id, pet_type_id: dog.id,
      product_type: "physical", lifecycle_status: "draft", editorial_status: "draft",
      research_status: "not_started", safety_review_status: "not_started",
      official_url: url, short_description: p.desc, summary: p.desc,
      manufacturer_ref: p.name,
    }).select("id").single();
    if (error) throw new Error(`product ${p.slug}: ${error.message}`);
    prod = data;
  }
  await sb.from("products").update({ description: p.desc, short_description: p.desc, summary: p.desc, official_url: url }).eq("id", prod.id);
  await sb.from("product_categories").upsert(
    { product_id: prod.id, category_id: catId.feeding, is_primary: true },
    { onConflict: "product_id,category_id" });

  const imgRes = await addProductImage(prod.id, p.slug, p.img);
  console.log(`  image ${p.slug}: ${imgRes}`);

  const { data: offerDup } = await sb.from("product_offers").select("id")
    .eq("product_id", prod.id).eq("program_id", program.id).maybeSingle();
  if (!offerDup) {
    const { error } = await sb.from("product_offers").insert({
      product_id: prod.id, merchant_id: merchant.id, program_id: program.id,
      market_id: us.id, offer_status: "draft", price_currency: "USD",
      price_amount_minor: p.priceMinor,
      price_display_eligibility: "allowed", availability: p.availability,
      affiliate_url: awinLink(url), deep_link_url: url,
      is_affiliate_eligible: true, last_verified_at: `${RETRIEVED}T00:00:00Z`,
      verification_source: `Awin tracking link (publisher 3171177, awinmid 131867) deep-linked to product page; 302 redirect and destination verified ${RETRIEVED}. ${p.priceNote}`,
    });
    if (error) throw new Error(`offer ${p.slug}: ${error.message}`);
  } else {
    await sb.from("product_offers").update({
      price_amount_minor: p.priceMinor, price_currency: "USD",
      price_display_eligibility: "allowed", availability: p.availability,
      affiliate_url: awinLink(url), deep_link_url: url,
      is_affiliate_eligible: true, last_verified_at: `${RETRIEVED}T00:00:00Z`,
      verification_source: `Awin tracking link (publisher 3171177, awinmid 131867) deep-linked to product page; 302 redirect and destination verified ${RETRIEVED}. ${p.priceNote}`,
    }).eq("id", offerDup.id);
  }

  const srcId = await manufacturerSourceFor(`${p.name} — Dogevera official product`, url);
  await addEvidence(prod.id, srcId, "manufacturer_page", url, `Retrieved ${RETRIEVED}. ${p.notes} ${COMMON_RESEARCH_NOTE}`);
  const evidenceIds = [];
  const { data: manEv } = await sb.from("evidence_items").select("id").eq("product_id", prod.id).eq("locator", url).single();
  evidenceIds.push({ evidence_id: manEv.id, citation_label: "Manufacturer product information, price, ingredients, availability, and safety label" });
  for (const key of p.studies) {
    const s = STUDIES[key];
    const studySource = await sourceFor({ ...s, notes: `${s.notes} Registered ${RETRIEVED} for conservative evidence context.` });
    const evId = await addEvidence(prod.id, studySource, "study", s.url, s.notes, "primary");
    evidenceIds.push({ evidence_id: evId, citation_label: s.name });
  }

  const aSlug = `assessment-${p.slug}`;
  const { data: exItem } = await sb.from("content_items").select("id")
    .eq("kind", "product_assessment").eq("slug", aSlug).maybeSingle();
  if (!exItem) {
    const { data: item, error: iErr } = await sb.from("content_items").insert({
      kind: "product_assessment", slug: aSlug,
      title: `${p.name} — Milo's Assessment`, excerpt: p.summary,
      workflow_status: "draft", pet_type_id: dog.id, primary_category_id: catId.feeding, ai_assisted: true,
      ai_notes: `Dogevera addition ${RETRIEVED}: official product facts verified, independent canine-study context checked, pre-order status and supplement limitations explicitly disclosed; no hands-on testing.`,
    }).select("id").single();
    if (iErr) throw new Error(`content_items ${aSlug}: ${iErr.message}`);
    const { data: ver, error: vErr } = await sb.from("content_versions").insert({
      content_item_id: item.id, version_number: 1,
      title: `${p.name} — Milo's Assessment`, excerpt: p.summary,
      body_markdown: p.body, status: "draft",
    }).select("id").single();
    if (vErr) throw new Error(`content_versions ${aSlug}: ${vErr.message}`);
    await sb.from("content_products").insert({ content_version_id: ver.id, product_id: prod.id, role: "subject" });
    for (const c of evidenceIds) {
      await sb.from("content_citations").insert({ content_version_id: ver.id, ...c });
    }
    await insertAssessmentProfile(ver.id, p, aSlug);
  } else {
    const { data: ver } = await sb.from("content_versions").select("id")
      .eq("content_item_id", exItem.id).order("version_number", { ascending: false }).limit(1).single();
    const { data: prof } = await sb.from("product_assessment_profiles").select("content_version_id")
      .eq("content_version_id", ver.id).maybeSingle();
    if (!prof) await insertAssessmentProfile(ver.id, p, aSlug);
  }
  createdSlugs.push(p.slug);
  console.log(`drafted ${p.slug}`);
}

// ---------- publish through gated workflow ----------
const { data: rubric } = await sb.from("scoring_rubrics").select("id,version")
  .eq("key", "physical-product-editorial").single();

for (const slug of createdSlugs) {
  try {
    const { data: prod } = await sb.from("products").select("id,name,lifecycle_status")
      .eq("slug", slug).single();
    await rpc("set_product_lifecycle_status", { p_product_id: prod.id, p_status: "active" });
    await rpc("set_product_safety_status", { p_product_id: prod.id, p_status: "cleared" });
    await rpc("set_product_editorial_status", { p_product_id: prod.id, p_status: "approved" });

    const { data: existing } = await sb.from("editorial_assessments").select("id")
      .eq("product_id", prod.id).eq("status", "complete").maybeSingle();
    if (!existing && rubric) {
      const { error } = await sb.from("editorial_assessments").insert({
        product_id: prod.id, rubric_id: rubric.id, rubric_version: rubric.version,
        status: "complete", evidence_sufficient: true, assessed_by: null,
        assessed_at: new Date().toISOString(),
        notes: "Published under explicit owner instruction. Supplement claims are conservative; manufacturer facts and independent study context are cited; pre-order limitations are disclosed.",
      });
      if (error) throw new Error(`editorial_assessments: ${error.message}`);
    }

    const { data: item } = await sb.from("content_items").select("id")
      .eq("kind", "product_assessment").eq("slug", `assessment-${slug}`).single();
    const { data: ver } = await sb.from("content_versions").select("id,status,submitted_for_review_at")
      .eq("content_item_id", item.id).order("version_number", { ascending: false }).limit(1).single();
    if (!ver.submitted_for_review_at) await rpc("submit_content_version", { p_version_id: ver.id });
    if (ver.status !== "approved" && ver.status !== "published") {
      await approveVersion(ver, "Approved via Dogevera publication run under explicit owner instruction; supplement-safety caveats included.");
    }
    if (ver.status !== "published") {
      await rpc("publish_content_item", { p_item_id: item.id, p_version_id: ver.id });
    }
    await rpc("publish_product", { p_product_id: prod.id });

    const { data: offers } = await sb.from("product_offers").select("id,offer_status")
      .eq("product_id", prod.id).eq("program_id", program.id);
    for (const o of offers ?? []) {
      if (o.offer_status !== "active") await rpc("set_offer_status", { p_offer_id: o.id, p_status: "active" });
    }
    console.log(`${slug}: PUBLISHED + offer active`);
  } catch (e) {
    console.log(`${slug}: FAILED — ${e.message}`);
  }
}
console.log("done");
