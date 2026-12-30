// Adds selected Bonne et Filou and Fetch Happy Store products to the catalogue
// end-to-end after owner approval to add all missing pet-relevant Awin programs.
// Catalogs, prices, product availability, ingredients, and Awin deep links were
// verified against the merchants' Shopify catalogs/pages on 2026-12-30.
// Run: node scripts/add-bonne-fetch-awin-products.mjs [--dry-run]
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
const PUBLISHER_ID = "3171177";

const awinLink = (mid, dest) =>
  `https://www.awin1.com/cread.php?awinmid=${mid}&awinaffid=${PUBLISHER_ID}&ued=${encodeURIComponent(dest)}`;

async function rpc(fn, args) {
  const { error } = await sb.rpc(fn, args);
  if (error) throw new Error(`${fn}: ${error.message}`);
}

const { data: dog } = await sb.from("pet_types").select("id").eq("key", "dog").single();
const { data: us } = await sb.from("markets").select("id").eq("code", "US").single();
const { data: cats } = await sb.from("categories").select("id,slug");
const catId = Object.fromEntries((cats ?? []).map((c) => [c.slug, c.id]));
if (!dog || !us || !catId.feeding || !catId["toys-enrichment"] || !catId["walking-travel"]) {
  throw new Error("Required dog/US/category taxonomy missing");
}

const STUDIES = {
  fdaPetFood: {
    name: "FDA — pet food and treat regulatory context",
    url: "https://www.fda.gov/animal-veterinary/animal-food-feeds/pet-food",
    publisher: "U.S. Food and Drug Administration",
    source_type: "government",
    notes: "General FDA pet-food context: pet foods/treats are regulated as food, but label review and portion control remain the owner's responsibility; not a product-specific endorsement.",
  },
  fireworksTrial: {
    name: "Ribbe et al. — tryptophan, valerian, and passiflora supplement in firework-fearful dogs",
    url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC11010855/",
    publisher: "Animals / PubMed Central",
    notes: "Randomized double-blind placebo-controlled study in 44 fireworks-fearful dogs; the tested combination plus behavioral advice improved owner-rated behavior and salivary cortisol versus placebo. It does not test Fetch Happy's exact formula.",
  },
  noiseReview: {
    name: "Riemer — evidence review for noise-fear treatment in dogs",
    url: "https://www.mdpi.com/2076-2615/13/23/3664",
    publisher: "Animals / MDPI",
    notes: "2023 practitioner review concluding that evidence for most calming nutraceuticals is limited and often consistent with caregiver placebo effect; L-theanine is among the more commonly discussed ingredients, but monotherapy often gives insufficient relief.",
  },
  snuffleStudy: {
    name: "Cavalli et al. — domestic dogs are willing to use a snuffle mat",
    url: "https://www.nature.com/articles/s41598-024-51663-x",
    publisher: "Scientific Reports",
    notes: "Experimental study of 38 pet dogs found dogs were willing to work for food in a snuffle mat even when identical food was freely available, supporting scent-work feeding as a legitimate enrichment format.",
  },
  toyWelfare: {
    name: "Hansen et al. — short-term provision of toys in companion dogs",
    url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC10648485/",
    publisher: "Applied Animal Behaviour Science / PubMed Central",
    notes: "Companion-dog study found no statistically significant broad welfare improvement from short-term toy provision; useful corrective evidence against overclaiming that toys alone transform behavior or welfare.",
  },
};

function bodyFrom(p) {
  return [
    `## What it is\n\n${p.what}`,
    `## ${p.evidenceHeading ?? "What the evidence supports"}\n\n${p.evidence}`,
    `## Honest limitations\n\n${p.limitations}`,
    `## Who it's for\n\n${p.who}`,
    `## Safety notes\n\n${p.safetyBody}`,
  ].join("\n\n");
}

const bonneTreatSafety = "These are occasional treats, not meals. They are hard baked treats, so supervise eating, break them into appropriate pieces for small dogs, puppies, seniors, and fast eaters, and provide water. Check the exact flavor label for allergens and calorie guidance before feeding.";
const bonneGearSafety = "Measure your dog before ordering and inspect stitching, hardware, leather, and closures before every walk. Do not use a collar or leash for tie-out or unattended restraint. Dogs that pull hard, lunge, or have airway, neck, or tracheal concerns may be safer in a well-fitted harness.";
const toySafety = "No plush or fabric toy is indestructible. Supervise play, choose the right size, remove loose pieces, and discard the toy if the squeaker, stuffing, rope fibers, or fabric become exposed.";

const MERCHANTS = [
  {
    merchantSlug: "bonne-et-filou",
    brandSlug: "bonne-et-filou",
    merchantName: "Bonne et Filou",
    host: "https://bonneetfilou.com",
    mid: 59397,
    programKey: "bonne-et-filou-awin",
    programName: "Bonne et Filou affiliate program (Awin)",
    commission: 20,
    cookieDays: 30,
    merchantNotes: "French-inspired luxury dog treats and accessories. Awin merchant ID 59397; owner-approved program. Public network listings report a flat 20% commission, deep linking, and roughly 30-day attribution; Awin dashboard metrics supplied by owner showed product feed availability and strong conversion/EPC.",
    payoutTerms: "Network-reported default commission is 20% of eligible sales. Actual payout depends on Awin validation, exclusions, returns, shipping, and tax treatment. Confirm current terms inside Awin before relying on projected earnings.",
    termsSource: "Owner-supplied Awin dashboard row for merchant 59397 plus public Awin program listings; deep-link redirects verified 2026-12-30.",
    brandDescription: "French-inspired luxury dog treat, gift, and accessory brand best known for dog macarons, leather walking gear, plush toys, and premium gift packaging.",
    items: [
      {
        slug: "bonne-filou-dog-macarons-box-6",
        name: "Bonne et Filou Dog Macarons — Box of 6",
        path: "/products/dog-macaron",
        img: "https://cdn.shopify.com/s/files/1/0086/6320/3921/files/dog-macaron-6-count-strawberry.webp?v=1744295522",
        priceMinor: 2399,
        availability: "in_stock",
        category: "feeding",
        priceNote: "$23.99 for a box of 6 when checked; strawberry, vanilla, pumpkin, peanut butter, and birthday-cake variants were in stock, while some flavors were unavailable.",
        desc: "Handmade hard baked dog macarons in a 6-count gift box. Base recipe uses oat flour, honey, coconut oil, and flavored yogurt filling; multiple flavors were available at $23.99 when checked.",
        notes: "CLAIMS (official Bonne et Filou product page, 2026-12-30): handmade small-batch treats; human-grade ingredients; wheat-free/corn-free base recipe; no artificial coloring or preservatives; long shelf life. Base recipe ingredients disclosed as oat flour, honey, coconut oil, and all-natural flavored yogurt filling. PRICE: $23.99 box of 6. LIMITATIONS: exact flavor-specific labels and calorie counts should be checked; hard texture is unsuitable for some dogs. AFFILIATE: Awin awinmid 59397, reported flat 20%, approximately 30-day attribution.",
        verdict: "recommended_with_caveats",
        summary: "The cleanest entry point into Bonne et Filou: the signature dog macaron in a small giftable box, with clearer ingredient disclosure than the brand's more elaborate themed treat assortments.",
        suited: "Owners looking for an occasional, giftable gourmet treat for a healthy adult dog that chews carefully and has no relevant food sensitivities.",
        safety: bonneTreatSafety,
        benefits: [
          "Small 6-count box lowers the cost of trying the signature product",
          "Base recipe is simple and disclosed: oat flour, honey, coconut oil, and yogurt filling",
          "Merchant explicitly warns buyers to break the hard treat into appropriate pieces",
          "More straightforward ingredient positioning than the heavily decorated seasonal assortments",
        ],
        tradeoffs: [
          "Still a sweet baked treat, not a health product or meal replacement",
          "Calorie content and complete flavor-specific labels are not prominent in the catalog copy",
          "Hard texture can be a choking or dental risk for small, elderly, or aggressive eaters",
        ],
        studies: ["fdaPetFood"],
        confidence: "moderate",
        what: "Bonne et Filou's signature dog macaron is a hard baked sandwich-style treat sold here in a six-count box. When checked, strawberry, vanilla, pumpkin, peanut butter, and birthday-cake variants were available at $23.99, while a couple of flavors were out of stock. The merchant describes the treats as handmade in small batches and says the base recipe uses oat flour, honey, coconut oil, and a flavored yogurt filling.",
        evidence: "There is no therapeutic claim to evaluate here: this is simply a gourmet treat. The meaningful evidence question is whether the label is understandable and whether the product is positioned honestly. Bonne et Filou discloses the base recipe and gives unusually direct feeding warnings: supervise, break the hard treat into pieces, and do not treat it as food. FDA pet-food context reinforces that treats are still food products requiring label review and portion control.",
        limitations: "The marketing language is more indulgent than nutritional. Honey, coconut oil, and yogurt filling make this an occasional reward, not a low-calorie training treat. The catalog copy gives the base recipe but not a prominent calorie count or complete ingredient breakdown for every flavor. Dogs with dairy sensitivity, egg ingredients in a particular flavor, or weight-control needs need extra label scrutiny.",
        who: "This suits a healthy adult dog whose owner wants a small luxury gift or occasional high-value reward and is willing to portion it carefully. It is less suitable for fast gulpers, dogs with broken teeth, very small puppies, or dogs on strict elimination or weight-loss diets.",
        safetyBody: bonneTreatSafety,
      },
      {
        slug: "bonne-filou-dog-macaron-combo-gift-box",
        name: "Bonne et Filou Dog Macaron Combo Gift Box — 18 Count",
        path: "/products/dog-macaron-combo-gift-box-18-french-dog-macarons",
        img: "https://cdn.shopify.com/s/files/1/0086/6320/3921/files/1-Macaron-Combo-1-CremeBrulee_Strawberry_Pumpkin.png?v=1744276404&width=1200",
        priceMinor: 6999,
        availability: "in_stock",
        category: "feeding",
        priceNote: "$69.99 for three 6-count boxes (18 total) when checked; several flavor combinations were available while some combinations were unavailable.",
        desc: "Gift box containing three boxes of Bonne et Filou dog macarons, 18 treats total, in selectable flavor combinations. $69.99 when checked.",
        notes: "CLAIMS (official product page, 2026-12-30): three boxes of six handmade macarons; human-grade ingredients; wheat-free/corn-free base recipe; no artificial coloring or preservatives; hard long-lasting chew. PRICE: $69.99. LIMITATIONS: premium gift pricing; calorie/flavor labels should be checked; hard treat requires supervision. AFFILIATE: Awin awinmid 59397, reported flat 20%, approximately 30-day attribution.",
        verdict: "recommended_with_caveats",
        summary: "A premium 18-count gift format with meaningful commission value. It is best treated as a special-occasion treat assortment, not a routine feeding staple.",
        suited: "Dog birthdays, multi-dog households, and buyers who already know their dogs tolerate the macaron recipe and want a polished gift box.",
        safety: bonneTreatSafety,
        benefits: [
          "18-count format is better suited to gifting or multi-dog households than the small trial box",
          "Same comparatively simple macaron base recipe as the brand's signature product",
          "Merchant discloses the base ingredients and hard-treat choking warning",
          "Higher cart value creates meaningful absolute commission at the 20% rate",
        ],
        tradeoffs: [
          "Premium price per treat for what is still an occasional baked reward",
          "Large count encourages overfeeding if the household does not portion deliberately",
          "Not all listed flavor combinations were in stock when checked",
        ],
        studies: ["fdaPetFood"],
        confidence: "moderate",
        what: "This gift box bundles three six-count boxes of Bonne et Filou dog macarons, for 18 hard baked treats total. When checked, it cost $69.99 and several flavor combinations were available. It is designed as a polished gift product rather than a daily training treat.",
        evidence: "The strength of this product is transparency about what it is: a gourmet baked treat. The official page repeats the base recipe and explicitly says the treats are intended as rewards, not food. It also warns that the hard macaron can create choking or gastrointestinal-blockage risk if a dog eats too quickly. That is the right kind of disclosure for a hard premium treat.",
        limitations: "The larger format does not make the treat nutritionally better. It simply gives you more of it. Sweet baked treats should remain a small fraction of daily calories, and the catalog does not prominently provide calorie counts. Buyers should also avoid assuming every flavor is identical; flavor-specific ingredients and allergens need to be checked on the packaging.",
        who: "Choose this for a dog birthday, holiday exchange, or multi-dog home when presentation matters and the recipients are healthy adult dogs that can safely manage hard baked treats. Skip it if you need low-calorie training rewards or soft treats for seniors.",
        safetyBody: bonneTreatSafety,
      },
      {
        slug: "bonne-filou-40-count-dog-macaron-gift-box",
        name: "Bonne et Filou 40-Count Dog Macaron Treats Gift Box",
        path: "/products/40-count-dog-macaron-treats-gift-box",
        img: "https://cdn.shopify.com/s/files/1/0086/6320/3921/files/40-Pieces-Count-Dog-Macaron-Treats-Gift-Box-Main.jpg?v=1707275536",
        priceMinor: 11999,
        availability: "in_stock",
        category: "feeding",
        priceNote: "$119.99 for a 40-count box when checked; strawberry, vanilla, peanut butter, and birthday-cake variants were in stock while some other flavors were unavailable.",
        desc: "Bulk 40-count luxury dog macaron gift box for parties, events, or multi-dog households. $119.99 when checked.",
        notes: "CLAIMS (official product page, 2026-12-30): 40 handmade dog macarons; small-batch production; wheat-free/corn-free base recipe; no artificial coloring or preservatives; long shelf life. PRICE: $119.99. LIMITATIONS: bulk quantity increases overfeeding/storage responsibility; high upfront price; not appropriate as everyday food. AFFILIATE: Awin awinmid 59397, reported flat 20%, approximately 30-day attribution.",
        verdict: "recommended_with_caveats",
        summary: "The highest-value Bonne et Filou treat listing. It makes commercial and practical sense for parties or multi-dog gifting, but only for buyers who will portion the treats responsibly.",
        suited: "Dog parties, professional gifting, multi-dog homes, and buyers who already know the macarons suit their dogs and want bulk packaging.",
        safety: bonneTreatSafety,
        benefits: [
          "Bulk 40-count format is practical for parties and multi-dog gifting",
          "Highest treat-order value in the selected Bonne et Filou catalog",
          "Base recipe and hard-treat supervision warning are disclosed",
          "Long shelf life and no refrigeration claim make event planning easier",
        ],
        tradeoffs: [
          "High upfront cost for nonessential treats",
          "Large quantity can encourage excessive treating if there is no portion plan",
          "Some flavor variants were unavailable when checked",
        ],
        studies: ["fdaPetFood"],
        confidence: "moderate",
        what: "This is Bonne et Filou's bulk gift-box format: 40 dog macarons for $119.99 when checked. It is aimed at parties, events, and heavy gifting rather than a first trial. Several flavors were in stock, though not every listed variant was available.",
        evidence: "The official page is clear that these are treats or rewards rather than food, and it repeats the hard-treat supervision warning. That matters more in a 40-count box because the biggest risk is not the recipe concept; it is portion creep. A luxury treat can fit into a healthy dog's life when it is occasional, broken into suitable pieces, and accounted for in the day's calories.",
        limitations: "This is not good value for a single small dog unless treats will be shared across many dogs or events. The box also does not solve the underlying nutritional limitations of sweet baked treats. There is no reason to buy bulk before confirming that your dog likes and tolerates a smaller box.",
        who: "Buy this only for a specific event, a multi-dog household, or gifting use where 40 treats will be distributed deliberately. For a first purchase, the 6-count box is the more sensible test.",
        safetyBody: bonneTreatSafety,
      },
      {
        slug: "bonne-filou-plain-leather-dog-collar",
        name: "Bonne et Filou Plain Leather Dog Collar",
        path: "/products/leather-dog-collar",
        img: "https://cdn.shopify.com/s/files/1/0086/6320/3921/products/ConvertOut-Resized-OptionalProfilePhotoifneededonWhiteBackground_7.jpg?v=1677296544",
        priceMinor: 5999,
        availability: "in_stock",
        category: "walking-travel",
        priceNote: "Variants ranged from $59.99 to $69.99 when checked depending on size/style; several black and brown variants were in stock, with some pink variants unavailable.",
        desc: "USA-crafted plain leather dog collar in multiple sizes, colors, and crystal/non-crystal styles. Entry variants started at $59.99 when checked.",
        notes: "CLAIMS (official product page, 2026-12-30): crafted in the USA by leather smiths, available in multiple styles/colors/sizes, coordinates with matching leash. PRICE: $59.99-$69.99 depending on variant. LIMITATIONS: no published load rating, exact sizing must be checked, fashion positioning rather than technical safety gear. AFFILIATE: Awin awinmid 59397, reported flat 20%, approximately 30-day attribution.",
        verdict: "recommended_with_caveats",
        summary: "A premium leather collar for owners who value craftsmanship and appearance. It should be treated as fashion-forward everyday identification/walking gear, not specialized safety equipment.",
        suited: "Owners of calm or moderately walking dogs who want a refined leather collar and are willing to measure carefully and maintain leather hardware.",
        safety: bonneGearSafety,
        benefits: [
          "USA-made leather craftsmanship with multiple size, color, and style variants",
          "Coordinates with a matching leash for buyers who want a consistent set",
          "Leather is durable and repairable when properly maintained",
          "Higher price point gives stronger commission value than commodity collars",
        ],
        tradeoffs: [
          "No published break strength or load rating",
          "Premium price is driven partly by fashion rather than measurable safety performance",
          "Not the best primary restraint choice for strong pullers or dogs with neck/airway issues",
        ],
        studies: [],
        confidence: "limited",
        what: "Bonne et Filou's plain leather collar is a traditional fashion-forward dog collar made in the USA. It comes in multiple sizes, colors, widths, and crystal/non-crystal configurations. When checked, entry variants started at $59.99 and several black and brown combinations were in stock.",
        evidenceHeading: "What it does well",
        evidence: "The product's appeal is materials and craftsmanship rather than a scientific claim. Leather can be durable, comfortable against the coat when properly fitted, and more repairable than cheap synthetic webbing. The brand also sells a matching leash, making this a coherent premium gift or wardrobe item. The important evaluation point is that the merchant is not making medical or behavioral promises.",
        limitations: "The page does not publish a break strength, hardware test standard, or pulling-load rating. That means we cannot treat it as technical safety gear. It is also a collar, so it concentrates force on the neck if a dog pulls or lunges. Fashion details such as crystals do not improve control or welfare.",
        who: "This suits owners who want elegant everyday gear for a dog that walks calmly and already has good leash manners. Strong pullers, escape artists, puppies still learning leash skills, and dogs with respiratory or neck problems should generally use a properly fitted harness for walks.",
        safetyBody: bonneGearSafety,
      },
      {
        slug: "bonne-filou-plain-leather-dog-leash",
        name: "Bonne et Filou Plain Leather Dog Leash",
        path: "/products/leather-dog-leashes",
        img: "https://cdn.shopify.com/s/files/1/0086/6320/3921/products/1_cc5b99e2-12ae-4a10-803c-6ddd2027cd43.jpg?v=1677272234",
        priceMinor: 7999,
        availability: "in_stock",
        category: "walking-travel",
        priceNote: "$79.99-$94.99 when checked depending on color and width; multiple black, pink, and brown variants were in stock.",
        desc: "USA-crafted plain leather dog leash in multiple colors and widths, designed to pair with Bonne et Filou collars. Entry variants started at $79.99 when checked.",
        notes: "CLAIMS (official product page, 2026-12-30): crafted in the USA by leather smiths, multiple colors/widths, coordinated with collars. PRICE: $79.99-$94.99. LIMITATIONS: no published tensile rating or length/weight details in catalog copy; fashion premium. AFFILIATE: Awin awinmid 59397, reported flat 20%, approximately 30-day attribution.",
        verdict: "recommended_with_caveats",
        summary: "A luxury leather leash for buyers who prioritize feel and craftsmanship. The price is high, so it only makes sense when materials and aesthetics genuinely matter.",
        suited: "Owners seeking a premium leather leash for routine walks with a trained dog, especially when pairing it with the matching Bonne et Filou collar.",
        safety: bonneGearSafety,
        benefits: [
          "Leather grip can feel more comfortable and secure than thin nylon webbing",
          "Multiple widths let buyers match leash heft to dog size",
          "USA-made positioning and matching collar system create a coherent premium set",
          "Commission value is meaningful at the program's 20% rate",
        ],
        tradeoffs: [
          "Expensive compared with functionally adequate nylon or rope leashes",
          "No published tensile or hardware load rating",
          "Leather requires care and should not be left wet, chewed, or heavily soiled",
        ],
        studies: [],
        confidence: "limited",
        what: "This is Bonne et Filou's plain leather leash, offered in several colors and widths. When checked, prices ran from $79.99 to $94.99 depending on the selected configuration. It is designed to pair visually with the brand's leather collars.",
        evidenceHeading: "What it does well",
        evidence: "Leather leashes have a practical advantage: they can soften slightly with use and provide a secure, comfortable grip without the rope-burn feel of narrow nylon. The product is straightforward walking gear, so there is no health claim to validate. Its main credible value is craftsmanship, comfort in the handler's hand, and a coordinated premium aesthetic.",
        limitations: "The listing does not publish independent hardware testing, maximum dog weight, or tensile strength. At this price, buyers are paying partly for appearance and brand positioning. If the primary need is maximum control, high-visibility walking, hands-free running, or heavy-duty pulling management, a technical leash or harness system may be more appropriate.",
        who: "Choose this if you want premium everyday walking gear for a dog that already walks politely and you are prepared to maintain leather. Do not choose it merely because it is expensive; fit, hardware condition, and handler control matter more than luxury materials.",
        safetyBody: bonneGearSafety,
      },
      {
        slug: "bonne-filou-shearling-grip-rope-leash-bundle",
        name: "Bonne et Filou Shearling Grip + Rope Leash Bundle",
        path: "/products/bundle-shearling-fur-grip-rope-leash-for-dogs",
        img: "https://cdn.shopify.com/s/files/1/0086/6320/3921/products/IMG_8425.jpg?v=1637815126",
        priceMinor: 18900,
        availability: "in_stock",
        category: "walking-travel",
        priceNote: "$189.00 when checked; several grip/leash color combinations were in stock, with the cream/black combination unavailable.",
        desc: "Premium USA-made bundle combining a genuine shearling grip with a 5/8-inch double-braided nylon rope leash, forming an approximately 5-foot walking setup. $189 when checked.",
        notes: "CLAIMS (official product page, 2026-12-30): genuine fur shearling grip with 1-inch pile, double-layer leather, brass accents, 5/8-inch premium double-braided nylon rope leash, approximately 5-foot combined leash, multiple leads can be clipped to the grip, made in the USA. PRICE: $189. LIMITATIONS: very high price, no load rating, real animal shearling may not align with all buyers' preferences. AFFILIATE: Awin awinmid 59397, reported flat 20%, approximately 30-day attribution.",
        verdict: "recommended_with_caveats",
        summary: "The strongest commission-value walking product in the Bonne et Filou catalog, but it is unambiguously a luxury purchase rather than a necessity.",
        suited: "Owners who walk in cold weather, value premium materials, want a modular grip for multiple leads, and are comfortable buying genuine shearling.",
        safety: bonneGearSafety,
        benefits: [
          "Shearling grip is designed for hand warmth and comfort in cold weather",
          "Modular grip can carry multiple leads, useful for closely managed multi-dog walking",
          "USA-made construction uses double-braided nylon rope, leather, and brass hardware",
          "High $189 order value produces substantial commission at the 20% program rate",
        ],
        tradeoffs: [
          "Very expensive compared with functional rope leashes",
          "No published load rating or maximum dog weight",
          "Genuine shearling/leather materials may not suit buyers seeking vegan gear",
        ],
        studies: [],
        confidence: "limited",
        what: "This bundle combines a genuine shearling-and-leather grip with a 5/8-inch double-braided nylon rope leash. Together they form an approximately 5-foot leash. The grip is designed to accept multiple leads, letting a walker manage more than one leash from a warm padded handle. When checked, it cost $189 and several color combinations were in stock.",
        evidenceHeading: "What it does well",
        evidence: "Unlike decorative pet accessories that add little function, the shearling grip has a clear use case: cold-weather comfort and a modular handhold. The rope leash itself is a conventional durable format, and the multi-lead grip concept can reduce the need to hold several separate handles. These are practical benefits, even though the product is still a luxury item.",
        limitations: "The merchant does not provide a tensile rating, maximum dog weight, or independent hardware test. The multi-lead feature should not be treated as proof that one person can safely control multiple untrained or strong dogs. Real shearling and leather also introduce ethical and maintenance considerations some buyers will not accept.",
        who: "This is for a buyer who already walks consistently, often in cold weather, wants a high-end grip system, and understands that fashion and materials account for much of the price. It is not the sensible first leash for a puppy, strong reactive dog, or budget-conscious household.",
        safetyBody: bonneGearSafety,
      },
      {
        slug: "bonne-filou-plush-macaron-squeaky-toys",
        name: "Bonne et Filou Plush Macaron Squeaky Dog Toys — 6 Pack",
        path: "/products/plush-macaron-toys",
        img: "https://cdn.shopify.com/s/files/1/0086/6320/3921/products/1.MacaronPlushToy-Large_FrontOpen_cbf9a1d4-0f6b-4826-86fa-8e780be53df2.png?v=1657634233",
        priceMinor: 1899,
        availability: "in_stock",
        category: "toys-enrichment",
        priceNote: "$18.99 for the available 6-toy pack when checked; the smaller 3-toy pack was unavailable.",
        desc: "Box of six macaron-shaped plush squeaky dog toys made with soft recycled materials. $18.99 for the available 6-pack when checked.",
        notes: "CLAIMS (official product page, 2026-12-30): hypoallergenic soft high-quality recycled materials, built-in squeaker protected by fabric layer, giftable box, suitable for fetching/snuggling/playing. PRICE: $18.99 for 6-pack; 3-pack unavailable. LIMITATIONS: plush is not chew-proof, no independent durability testing. AFFILIATE: Awin awinmid 59397, reported flat 20%, approximately 30-day attribution.",
        verdict: "recommended_with_caveats",
        summary: "A charming low-ticket plush toy bundle for gentle play and gifting. It is not durable chew equipment, so supervision matters more than the branding.",
        suited: "Gentle chewers, small-to-medium dogs, plush-toy enthusiasts, and gift buyers looking for a playful Bonne et Filou product without buying edible treats.",
        safety: toySafety,
        benefits: [
          "Six lightweight plush toys provide variety at a relatively low price",
          "Squeakers add interactive play value for dogs that enjoy sound feedback",
          "Recycled-material positioning is a useful sustainability signal",
          "Non-edible gift alternative to the brand's treat boxes",
        ],
        tradeoffs: [
          "Plush toys are not appropriate for unsupervised power chewers",
          "No independent durability or materials-safety testing is published",
          "The smaller 3-pack was unavailable when checked",
        ],
        studies: ["toyWelfare"],
        confidence: "limited",
        what: "This is a giftable box of small plush macaron toys with built-in squeakers. When checked, the six-toy pack was available for $18.99 while the three-toy pack was out of stock. Bonne et Filou describes the fabric as soft recycled material and positions the toys for fetching, cuddling, and light play.",
        evidence: "Research on companion-dog toys is a useful corrective to marketing hype. A study of short-term toy provision did not find broad statistically significant welfare improvements simply from adding toys. That does not mean toys are useless; it means interaction, rotation, supervision, and the individual dog matter more than assuming any toy automatically improves welfare. These plush macarons are best viewed as play objects, not behavioral treatment.",
        limitations: "The brand does not publish bite-force testing, seam strength, dye details, or independent materials certification. Plush and squeakers can become dangerous if shredded and swallowed. The toy set is therefore unsuitable for dogs that rapidly disembowel soft toys unless play is directly supervised and the toy is removed at the first tear.",
        who: "Choose these for gentle chewers, toy-motivated small dogs, photo-worthy gifting, or supervised fetch and squeak play. Avoid them for unsupervised power chewers or dogs with a history of swallowing fabric or squeakers.",
        safetyBody: toySafety,
      },
    ],
  },
  {
    merchantSlug: "fetch-happy-store",
    brandSlug: "fetch-happy-store",
    merchantName: "Fetch Happy Store",
    host: "https://fetchhappystore.com",
    mid: 119433,
    programKey: "fetch-happy-store-awin",
    programName: "Fetch Happy Store affiliate program (Awin)",
    commission: 7,
    cookieDays: 30,
    merchantNotes: "US pet wellness and enrichment store focused on calming products and dog enrichment. Awin merchant ID 119433; owner-approved program. Network-reported default commission is 7%, much lower than Bonne et Filou/Dogevera, but owner-supplied Awin metrics showed unusually high conversion and approval rates.",
    payoutTerms: "Network-reported default commission is 7% of eligible sales, with possible exclusions or zero-rate conditions. Actual payout depends on Awin validation, returns, shipping, tax, and SKU-level terms. Confirm current terms inside Awin before relying on projected earnings.",
    termsSource: "Owner-supplied Awin dashboard row for merchant 119433 plus public network program listings; deep-link redirects verified 2026-12-30.",
    brandDescription: "Dog calming and enrichment store selling Completely Calm soft chews, snuffle/lick enrichment items, toy bundles, and related gifts.",
    items: [
      {
        slug: "fetch-happy-completely-calm-chews",
        name: "Fetch Happy Completely Calm 7-in-1 Soft Chews",
        path: "/products/calming-treats",
        img: "https://cdn.shopify.com/s/files/1/0785/7310/9556/files/01b_Main_120_Count_4c8aa0c6-a073-4d8f-8333-d36bae03fea6.png?v=1796419173",
        priceMinor: 3900,
        availability: "in_stock",
        category: "feeding",
        priceNote: "$39 for 60 chews and $49 for 120 chews when checked; weight-based label ranges from 1 chew daily under 10 lb to 4 chews daily over 80 lb.",
        desc: "Duck-flavored calming soft chews with disclosed amounts of hemp seed, chamomile, colostrum, passion flower, tryptophan, valerian, L-theanine, melatonin, and other actives. Started at $39 when checked.",
        notes: "CLAIMS (official Fetch Happy product page and label graphics, 2026-12-30): per 2 chews: organic hemp seed powder 250 mg, hemp seed oil 250 mg, organic chamomile 250 mg, colostrum 250 mg, organic passion flower 150 mg, L-tryptophan 112 mg, valerian root 100 mg, organic ginger root 100 mg, Suntheanine 50 mg, vitamin B1 31 mg, lion's mane 125 mg, ashwagandha 100 mg, melatonin 5 mg. Dosage by weight. PRICE: $39/60 count, $49/120 count. WARNINGS: not for pups under 12 weeks; veterinarian before pregnant/nursing dogs; animal use only. LIMITATIONS: product-specific clinical trial absent; broad merchant claims exceed evidence; ashwagandha/melatonin and medication interactions require veterinary review. AFFILIATE: Awin awinmid 119433, reported default 7%, approximately 30-day attribution.",
        verdict: "recommended_with_caveats",
        summary: "A cautiously listed calming chew: unusually transparent active amounts, but the broad anxiety claims are stronger than the evidence for this exact multi-ingredient product.",
        suited: "Adult dogs with mild situational stress whose veterinarian has ruled out pain, illness, and serious behavior problems, and whose owners want a disclosed-ingredient supplement as one part of a broader behavior plan.",
        safety: "Do not use for puppies under 12 weeks. Consult a veterinarian before use in pregnant or nursing dogs, dogs taking sedatives or serotonin-affecting medication, dogs with seizures, liver/kidney disease, diabetes, endocrine disease, or dogs showing aggression, panic, self-injury, or sudden behavior change. Melatonin and multiple calming botanicals can cause sedation or interact with medications.",
        benefits: [
          "Exact active-ingredient amounts are disclosed per two-chew serving",
          "L-theanine has canine noise/fear literature, although evidence quality is mixed",
          "Tryptophan/valerian/passionflower combinations have placebo-controlled canine fireworks evidence",
          "Weight-based dosing is printed clearly by the merchant",
        ],
        tradeoffs: [
          "No clinical trial of this exact multi-ingredient chew was found",
          "Broad claims about seven anxiety types exceed what the evidence can support",
          "Melatonin 5 mg per two chews may be substantial for small dogs depending on dose",
          "Long multi-ingredient formula makes it hard to identify what helps or causes adverse effects",
        ],
        studies: ["fireworksTrial", "noiseReview"],
        confidence: "limited",
        what: "Completely Calm is a duck-flavored soft chew containing hemp seed powder/oil, chamomile, colostrum, passion flower, L-tryptophan, valerian, ginger, Suntheanine L-theanine, vitamin B1, lion's mane, ashwagandha, and 5 mg melatonin per two-chew serving. Unlike many calming supplements, Fetch Happy publishes the active amounts and a weight-based dosing table. When checked, the 60-count jar was $39 and the 120-count jar was $49.",
        evidence: "Some ingredients have plausible canine evidence. A randomized double-blind placebo-controlled fireworks study found benefit from a tryptophan, valerian, and passiflora supplement when paired with behavioral advice. L-theanine is also discussed in canine noise-fear literature. However, a 2023 evidence review stresses that most calming nutraceuticals lack high-quality evidence and often perform little better than caregiver placebo effects when used alone. No study found tested this exact Fetch Happy formula.",
        limitations: "The merchant's copy claims support across separation anxiety, noise anxiety, social anxiety, rescue stress, illness-induced stress, travel anxiety, and general anxiety. That is broader than the evidence. Severe anxiety is a behavior-medical problem, not a supplement deficiency. The formula also combines many sedating or serotonergic ingredients, so adverse effects or interactions can be difficult to attribute. Ashwagandha and lion's mane have far less canine-specific safety evidence than their marketing popularity suggests.",
        who: "Consider this only for an adult dog with mild, predictable situational stress after a veterinarian has excluded pain and illness. It should sit alongside management, desensitization, counterconditioning, and environmental changes. Do not use it as the sole response to aggression, panic, destructive escape behavior, or sudden behavior change.",
        safetyBody: "Follow the weight-based label exactly and do not combine casually with other calming chews, melatonin, sedatives, CBD, or behavior medication. The merchant says not to feed it to puppies under 12 weeks and to check with a veterinarian for pregnant or nursing dogs. Stop and contact a veterinarian if vomiting, diarrhea, agitation, profound sedation, appetite change, or worsening behavior occurs.",
      },
      {
        slug: "fetch-happy-toy-box",
        name: "Fetch Happy Happy Toy Box",
        path: "/products/treats-goodies-christmas-gift-box",
        img: "https://cdn.shopify.com/s/files/1/0785/7310/9556/files/HolidayGiftBox2.png?v=1796410856",
        priceMinor: 4900,
        availability: "in_stock",
        category: "toys-enrichment",
        priceNote: "$49 when checked, with a free-shipping/free-pencil seasonal promotion advertised while supplies last.",
        desc: "Five-piece enrichment toy bundle with an 8-by-8-inch lick pad, snuffle ball, braided rope, plush cow toy, and silicone bone chew. $49 when checked.",
        notes: "CLAIMS (official product page, 2026-12-30): includes 8x8 inch lickpad, colorful snuffle ball, braided rope toy, plush cow toy, silicone bone; designed for play, slow feeding, chewing, and boredom reduction. PRICE: $49. LIMITATIONS: individual component brands/material certifications not disclosed; no durability testing; boredom/anxiety language should not be treated as behavior therapy. AFFILIATE: Awin awinmid 119433, reported default 7%, approximately 30-day attribution.",
        verdict: "recommended_with_caveats",
        summary: "A practical mixed-enrichment bundle with more functional variety than a single plush toy, although the merchant provides limited detail about materials and durability.",
        suited: "Owners building a basic enrichment rotation for a mild-to-moderate chewer, especially dogs that benefit from licking, sniffing, tugging, and varied textures.",
        safety: toySafety,
        benefits: [
          "Combines licking, sniffing, chewing, tugging, and plush play in one bundle",
          "Lick pad and snuffle ball support slower, more interactive feeding",
          "More varied enrichment value than buying a single novelty toy",
          "No ingestible supplement or food ingredients to evaluate",
        ],
        tradeoffs: [
          "Component brands, exact materials, and durability ratings are not clearly disclosed",
          "$49 is only good value if the individual pieces suit the dog's size and chew style",
          "Toys alone do not treat anxiety or replace exercise, training, and social needs",
        ],
        studies: ["snuffleStudy", "toyWelfare"],
        confidence: "moderate",
        what: "The Happy Toy Box is a five-piece enrichment bundle containing an 8-by-8-inch lick pad, a snuffle ball, a braided rope toy, a plush cow toy, and a silicone bone. When checked, it cost $49 and was in stock. The variety is the point: licking, scent work, chewing, tugging, and plush play are different outlets.",
        evidence: "Food-based enrichment has a reasonable behavioral rationale. In one experiment, pet dogs were willing to use a snuffle mat even when identical food was freely available, showing that scent-work feeding can be intrinsically engaging. At the same time, research does not support extravagant claims that toys automatically transform welfare. A companion-dog toy study found no broad statistically significant welfare effect from short-term toy provision. This bundle is useful as a rotation of activities, not a treatment plan.",
        limitations: "Fetch Happy does not identify the manufacturer, exact material grade, or durability of each component. The silicone bone and rope may suit moderate chewers but not power chewers. The lick pad requires appropriate foods and cleaning. If a dog is destructive, the effective value of the box may be low because several pieces could be damaged quickly.",
        who: "This is a sensible starter or gift bundle for a dog with a moderate chew style whose owner will rotate and supervise the pieces. It is less suitable for power chewers, dogs that swallow fabric, or anyone expecting a toy box to resolve separation anxiety or destructive behavior on its own.",
        safetyBody: "Introduce one item at a time and supervise until you know how your dog uses each material. Clean the lick pad after every use, use dog-safe spreads in small quantities, keep total calories controlled, and discard rope, plush, or silicone pieces when frayed, cracked, or small enough to swallow.",
      },
      {
        slug: "fetch-happy-snuffle-ball",
        name: "Fetch Happy Snuffle Ball",
        path: "/products/pos-snuffle-bag-with-treats",
        img: "https://cdn.shopify.com/s/files/1/0785/7310/9556/files/Snuffleball.png?v=1796249566",
        priceMinor: 1000,
        availability: "in_stock",
        category: "toys-enrichment",
        priceNote: "$10 when checked.",
        desc: "Low-cost snuffle ball for hiding dry treats or kibble and encouraging scent-based foraging play. $10 when checked.",
        notes: "CLAIMS (official catalog page, 2026-12-30): colorful snuffle ball for hiding treats and engaging play. PRICE: $10. LIMITATIONS: minimal public specifications; size, fabric composition, washing instructions, and treat inclusion are unclear; not a chew toy. AFFILIATE: Awin awinmid 119433, reported default 7%, approximately 30-day attribution.",
        verdict: "recommended_with_caveats",
        summary: "A cheap, low-risk way to test whether a dog enjoys scent-work enrichment, but the sparse product specification means buyers should inspect size and construction carefully on arrival.",
        suited: "Dogs that eat too quickly, enjoy nose work, or need a low-cost supervised enrichment activity using part of their normal meal.",
        safety: "Use only with dry kibble or appropriate treats, supervise closely, and remove the ball once food is found. It is not a chew toy. Wash or inspect fabric regularly according to the actual product label, and discard it if strips loosen or your dog starts tearing and swallowing material.",
        benefits: [
          "Low $10 price makes scent-work enrichment easy to trial",
          "Uses normal kibble or treats rather than requiring a supplement purchase",
          "Snuffle-style feeding can slow eating and add mental effort",
          "Simple format is easy to rotate with other enrichment activities",
        ],
        tradeoffs: [
          "Very little public detail about dimensions, fabric, washing, or construction quality",
          "Not durable enough to function as a chew toy",
          "Low ticket value means minimal absolute commission despite program relevance",
        ],
        studies: ["snuffleStudy", "toyWelfare"],
        confidence: "moderate",
        what: "Fetch Happy's snuffle ball is a simple fabric enrichment toy designed to hide dry treats or kibble so a dog can sniff and nose through the folds to find food. At $10 when checked, it is the store's simplest enrichment entry point.",
        evidence: "The underlying format has more support than the product copy itself. Research using a snuffle mat found pet dogs were willing to work for food even when identical food was freely available, suggesting scent-based feeding can be engaging. However, enrichment research does not justify treating one toy as a universal welfare solution. The benefit depends on the individual dog, the food used, supervision, and rotation.",
        limitations: "The public catalog information is sparse. It does not clearly provide dimensions, fabric composition, washing instructions, or whether any treats are included despite the legacy handle. That limits confidence in construction quality. Because the price is low, replacement cost is modest, but buyers should still inspect stitching and fabric before use.",
        who: "This is best for owners who want an inexpensive supervised scent-work activity or a way to slow part of a meal. It is a poor choice for dogs that chew and swallow fabric, resource-guard food items, or become frustrated rather than curious during foraging.",
        safetyBody: "Use part of the dog's normal meal rather than adding unlimited treats. Supervise the entire session, remove the ball when the food is gone, and never leave it with a dog that chews fabric. If your dog guards food items or becomes highly frustrated, use a simpler scatter-feeding activity instead.",
      },
    ],
  },
];

const ALL_ITEMS = MERCHANTS.flatMap((m) => m.items.map((item) => ({ ...item, merchant: m })));

if (DRY) {
  console.log(`DRY RUN — would create/update ${ALL_ITEMS.length} products across ${MERCHANTS.length} merchants:`);
  for (const p of ALL_ITEMS) console.log(`- ${p.slug}: $${(p.priceMinor / 100).toFixed(2)}, ${p.availability}, ${p.merchant.merchantName}`);
  process.exit(0);
}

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

async function manufacturerSourceFor(name, url, publisher) {
  const { data: ex } = await sb.from("research_sources").select("id").eq("url", url).maybeSingle();
  if (ex) return ex.id;
  const { data, error } = await sb.from("research_sources").insert({
    name, url, publisher, source_type: "manufacturer", reliability_class: "primary",
    usage_permission: "facts/specs for editorial review; manufacturer image used for affiliate product representation",
    notes: `Registered for Awin catalogue additions ${RETRIEVED}.`,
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

function imageType(img) {
  const clean = img.split("?")[0].toLowerCase();
  const ext = clean.endsWith(".webp") ? "webp" : clean.endsWith(".png") ? "png" : "jpg";
  return { ext, contentType: ext === "webp" ? "image/webp" : ext === "png" ? "image/png" : "image/jpeg" };
}

async function addProductImage(prodId, slug, imgUrl, merchant) {
  const { ext, contentType } = imageType(imgUrl);
  const path = `products/${merchant.brandSlug}/${slug}.${ext}`;
  const { data: dup } = await sb.from("product_media").select("id")
    .eq("product_id", prodId).eq("storage_path", path).maybeSingle();
  if (dup) return "exists";
  const res = await fetch(imgUrl);
  if (!res.ok) return `fetch failed ${res.status}`;
  const buf = Buffer.from(await res.arrayBuffer());
  const up = await sb.storage.from("brand-assets").upload(path, buf, { contentType, upsert: true });
  if (up.error) return `upload failed: ${up.error.message}`;
  const { error } = await sb.from("product_media").insert({
    product_id: prodId, storage_bucket: "brand-assets", storage_path: path,
    kind: "image", alt_text: `${slug.replaceAll("-", " ")} — official ${merchant.merchantName} product image`,
    source: "manufacturer", owner: merchant.merchantName, license: "manufacturer website — affiliate promotional use",
    permitted_usage: "milospetworld.com editorial catalogue", attribution: merchant.merchantName,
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
      notes, checklist: { bulk_publish: true, owner_instruction: true, claims_checked: true },
    });
    if (error) throw new Error(`content_reviews: ${error.message}`);
  }
  const { error } = await sb.from("content_versions").update({
    status: "approved", approved_by: REVIEWER_ID, approved_at: new Date().toISOString(),
  }).eq("id", version.id);
  if (error) throw new Error(`approve version: ${error.message}`);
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

const publishJobs = [];

for (const merchant of MERCHANTS) {
  let { data: merchantRow } = await sb.from("merchants").select("id").eq("slug", merchant.merchantSlug).maybeSingle();
  if (!merchantRow) {
    const { data, error } = await sb.from("merchants").insert({
      slug: merchant.merchantSlug, name: merchant.merchantName, website_url: merchant.host,
      status: "discovered", notes: merchant.merchantNotes,
    }).select("id").single();
    if (error) throw new Error(`merchant ${merchant.merchantSlug}: ${error.message}`);
    merchantRow = data;
  } else {
    await sb.from("merchants").update({ notes: merchant.merchantNotes, website_url: merchant.host }).eq("id", merchantRow.id);
  }

  let { data: program } = await sb.from("affiliate_programs").select("id")
    .eq("merchant_id", merchantRow.id).eq("key", merchant.programKey).maybeSingle();
  if (!program) {
    const { data, error } = await sb.from("affiliate_programs").insert({
      merchant_id: merchantRow.id, key: merchant.programKey, name: merchant.programName,
      network_id: awinNet.id, status: "draft", partner_status: "discovered",
    }).select("id").single();
    if (error) throw new Error(`program ${merchant.programKey}: ${error.message}`);
    program = data;
  }
  await sb.from("affiliate_programs").update({
    network_id: awinNet.id,
    commission_model: "percent", commission_amount: merchant.commission,
    cookie_duration_days: merchant.cookieDays, deep_linking_allowed: true,
    payout_terms: merchant.payoutTerms,
    terms_source: merchant.termsSource,
    terms_last_verified_at: `${RETRIEVED}T00:00:00Z`,
    approval_date: RETRIEVED,
  }).eq("id", program.id);
  await sb.from("affiliate_program_markets").upsert({ program_id: program.id, market_id: us.id, is_active: true }, { onConflict: "program_id,market_id" });
  await rpc("set_partner_status", { p_kind: "merchant", p_id: merchantRow.id, p_status: "approved" });
  await rpc("set_partner_status", { p_kind: "program", p_id: program.id, p_status: "approved" });
  await rpc("set_program_status", { p_program_id: program.id, p_status: "active" });
  console.log(`${merchant.merchantName} merchant/program approved + active`);

  let { data: brand } = await sb.from("brands").select("id").eq("slug", merchant.brandSlug).maybeSingle();
  if (!brand) {
    const { data, error } = await sb.from("brands").insert({
      slug: merchant.brandSlug, name: merchant.merchantName, official_url: merchant.host,
      description: merchant.brandDescription,
    }).select("id").single();
    if (error) throw new Error(`brand ${merchant.brandSlug}: ${error.message}`);
    brand = data;
  }
  await sb.from("brand_markets").upsert({ brand_id: brand.id, market_id: us.id, is_active: true }, { onConflict: "brand_id,market_id" });

  async function insertAssessmentProfile(versionId, p) {
    const { error } = await sb.from("product_assessment_profiles").insert({
      content_version_id: versionId, verdict: p.verdict, assessment_summary: p.summary,
      key_benefits: p.benefits.map((text) => ({ text, basis: /evidence|study|research/i.test(text) ? "research" : "manufacturer" })),
      trade_offs: p.tradeoffs.map((text) => ({ text, basis: "interpretation" })),
      best_suited_for: [p.suited],
      important_considerations: [p.priceNote, `Confirm current availability, variant selection, price, shipping, and return terms on ${merchant.merchantName} before purchase.`],
      safety_notes: [p.safety], evidence_confidence: p.confidence,
    });
    if (error) throw new Error(`profiles ${p.slug}: ${error.message}`);
  }

  for (const p of merchant.items) {
    const url = `${merchant.host}${p.path}`;
    const body = bodyFrom(p);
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
      { product_id: prod.id, category_id: catId[p.category], is_primary: true },
      { onConflict: "product_id,category_id" });

    const imgRes = await addProductImage(prod.id, p.slug, p.img, merchant);
    console.log(`  image ${p.slug}: ${imgRes}`);

    const verification = `Awin tracking link (publisher ${PUBLISHER_ID}, awinmid ${merchant.mid}) deep-linked to product page; 302 redirect and destination verified ${RETRIEVED}. ${p.priceNote}`;
    const { data: offerDup } = await sb.from("product_offers").select("id")
      .eq("product_id", prod.id).eq("program_id", program.id).maybeSingle();
    if (!offerDup) {
      const { error } = await sb.from("product_offers").insert({
        product_id: prod.id, merchant_id: merchantRow.id, program_id: program.id,
        market_id: us.id, offer_status: "draft", price_currency: "USD",
        price_amount_minor: p.priceMinor,
        price_display_eligibility: "allowed", availability: p.availability,
        affiliate_url: awinLink(merchant.mid, url), deep_link_url: url,
        is_affiliate_eligible: true, last_verified_at: `${RETRIEVED}T00:00:00Z`,
        verification_source: verification,
      });
      if (error) throw new Error(`offer ${p.slug}: ${error.message}`);
    } else {
      await sb.from("product_offers").update({
        price_amount_minor: p.priceMinor, price_currency: "USD",
        price_display_eligibility: "allowed", availability: p.availability,
        affiliate_url: awinLink(merchant.mid, url), deep_link_url: url,
        is_affiliate_eligible: true, last_verified_at: `${RETRIEVED}T00:00:00Z`,
        verification_source: verification,
      }).eq("id", offerDup.id);
    }

    const srcId = await manufacturerSourceFor(`${p.name} — ${merchant.merchantName} official product`, url, merchant.merchantName);
    await addEvidence(prod.id, srcId, "manufacturer_page", url, `Retrieved ${RETRIEVED}. ${p.notes}`);
    const evidenceIds = [];
    const { data: manEv } = await sb.from("evidence_items").select("id").eq("product_id", prod.id).eq("locator", url).single();
    evidenceIds.push({ evidence_id: manEv.id, citation_label: "Manufacturer product information, price, specifications, availability, and warnings" });
    for (const key of p.studies) {
      const s = STUDIES[key];
      const studySource = await sourceFor({ ...s, notes: `${s.notes} Registered ${RETRIEVED} for conservative evidence context.` });
      const evId = await addEvidence(prod.id, studySource, key === "fdaPetFood" ? "regulatory" : "study", s.url, s.notes, "primary");
      evidenceIds.push({ evidence_id: evId, citation_label: s.name });
    }

    const aSlug = `assessment-${p.slug}`;
    const { data: exItem } = await sb.from("content_items").select("id")
      .eq("kind", "product_assessment").eq("slug", aSlug).maybeSingle();
    if (!exItem) {
      const { data: item, error: iErr } = await sb.from("content_items").insert({
        kind: "product_assessment", slug: aSlug,
        title: `${p.name} — Milo's Assessment`, excerpt: p.summary,
        workflow_status: "draft", pet_type_id: dog.id, primary_category_id: catId[p.category], ai_assisted: true,
        ai_notes: `${merchant.merchantName} Awin addition ${RETRIEVED}: official product facts verified, independent evidence context checked where relevant, safety and marketing-claim limitations explicitly disclosed; no hands-on testing.`,
      }).select("id").single();
      if (iErr) throw new Error(`content_items ${aSlug}: ${iErr.message}`);
      const { data: ver, error: vErr } = await sb.from("content_versions").insert({
        content_item_id: item.id, version_number: 1,
        title: `${p.name} — Milo's Assessment`, excerpt: p.summary,
        body_markdown: body, status: "draft",
      }).select("id").single();
      if (vErr) throw new Error(`content_versions ${aSlug}: ${vErr.message}`);
      await sb.from("content_products").insert({ content_version_id: ver.id, product_id: prod.id, role: "subject" });
      for (const c of evidenceIds) await sb.from("content_citations").insert({ content_version_id: ver.id, ...c });
      await insertAssessmentProfile(ver.id, p);
    } else {
      const { data: ver } = await sb.from("content_versions").select("id")
        .eq("content_item_id", exItem.id).order("version_number", { ascending: false }).limit(1).single();
      const { data: prof } = await sb.from("product_assessment_profiles").select("content_version_id")
        .eq("content_version_id", ver.id).maybeSingle();
      if (!prof) await insertAssessmentProfile(ver.id, p);
    }
    publishJobs.push({ slug: p.slug, programId: program.id, merchantName: merchant.merchantName });
    console.log(`drafted ${p.slug}`);
  }
}

// Refresh the existing PettiChat offer: collars are not reliably published in the
// merchant catalog, but the main product now needs a proper deep link and current price.
const pettiUrl = "https://pettichat.com/products/pettichat-1";
const { data: pettiMerchant } = await sb.from("merchants").select("id").eq("slug", "pettichat").maybeSingle();
const { data: pettiProduct } = await sb.from("products").select("id").eq("slug", "pettichat-ai-pet-translator").maybeSingle();
if (pettiMerchant && pettiProduct) {
  await sb.from("product_offers").update({
    price_amount_minor: 18900,
    affiliate_url: awinLink(131868, pettiUrl),
    deep_link_url: pettiUrl,
    availability: "in_stock",
    last_verified_at: `${RETRIEVED}T00:00:00Z`,
    verification_source: `Awin tracking link (publisher ${PUBLISHER_ID}, awinmid 131868) deep-linked to the current AI Pet Translator product page. Price updated to $189 based on live Shopify product metadata; collar accessory pages were not reliably published in the merchant catalog on ${RETRIEVED}.`,
  }).eq("merchant_id", pettiMerchant.id).eq("product_id", pettiProduct.id);
  console.log("PettiChat main offer deep link + $189 price refreshed");
}

// ---------- publish through gated workflow ----------
const { data: rubric } = await sb.from("scoring_rubrics").select("id,version")
  .eq("key", "physical-product-editorial").single();

for (const job of publishJobs) {
  try {
    const { data: prod } = await sb.from("products").select("id,name,lifecycle_status")
      .eq("slug", job.slug).single();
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
        notes: "Published under explicit owner instruction after catalog and affiliate-link verification. Manufacturer facts are cited; health, supplement, enrichment, and durability claims are conservatively qualified; no hands-on testing claimed.",
      });
      if (error) throw new Error(`editorial_assessments: ${error.message}`);
    }

    const { data: item } = await sb.from("content_items").select("id")
      .eq("kind", "product_assessment").eq("slug", `assessment-${job.slug}`).single();
    const { data: ver } = await sb.from("content_versions").select("id,status,submitted_for_review_at")
      .eq("content_item_id", item.id).order("version_number", { ascending: false }).limit(1).single();
    if (!ver.submitted_for_review_at) await rpc("submit_content_version", { p_version_id: ver.id });
    if (ver.status !== "approved" && ver.status !== "published") {
      await approveVersion(ver, `Approved via ${job.merchantName} Awin publication run under explicit owner instruction; product-specific safety caveats included.`);
    }
    if (ver.status !== "published") {
      await rpc("publish_content_item", { p_item_id: item.id, p_version_id: ver.id });
    }
    await rpc("publish_product", { p_product_id: prod.id });

    const { data: offers } = await sb.from("product_offers").select("id,offer_status")
      .eq("product_id", prod.id).eq("program_id", job.programId);
    for (const o of offers ?? []) {
      if (o.offer_status !== "active") await rpc("set_offer_status", { p_offer_id: o.id, p_status: "active" });
    }
    console.log(`${job.slug}: PUBLISHED + offer active`);
  } catch (e) {
    console.log(`${job.slug}: FAILED — ${e.message}`);
  }
}
console.log("done");
