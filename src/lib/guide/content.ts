import type { Guide, GuideRules, GuideSection } from "./types";

const usd = (n: number) => `$${n.toLocaleString("en-US")}`;

const ACCEPTED_STATES = ["OH", "PA", "MI", "IN", "IL", "WI", "MN", "IA", "MO", "KY", "TN", "NC", "GA", "VA", "MD", "NY", "NJ", "CT", "MA", "KS", "NE"];
const REFER_STATES = ["SC", "AL", "OK", "CO", "TX", "FL"];

/**
 * The guide is written once here. The same object is stored in the database, given to the
 * triage agent, and typeset into the 22-page PDF, so a citation always matches the page.
 */
export function buildGuide(o: { version: string; effectiveDate: string; referSingleIncurred: number }): Guide {
  const rules: GuideRules = {
    industries: [
      { code: "MFG-LIGHT", name: "Light manufacturing and machine shops", appetite: "preferred", sectionId: "2.1" },
      { code: "MFG-WOOD", name: "Furniture and finished wood products", appetite: "accepted", sectionId: "2.1" },
      { code: "PRINT", name: "Commercial printing", appetite: "preferred", sectionId: "2.1" },
      { code: "WHSE-DRY", name: "Dry warehousing and logistics", appetite: "accepted", sectionId: "2.2" },
      { code: "WHSE-COLD", name: "Cold storage (non-ammonia refrigeration)", appetite: "refer", sectionId: "2.2" },
      { code: "WHOLESALE", name: "Wholesale distribution", appetite: "preferred", sectionId: "2.2" },
      { code: "HOSP-HOTEL", name: "Hotels and limited-service lodging", appetite: "accepted", sectionId: "2.3" },
      { code: "HOSP-FOOD", name: "Full-service restaurants", appetite: "accepted", sectionId: "2.3" },
      { code: "OFFICE", name: "Professional and medical offices", appetite: "preferred", sectionId: "2.4" },
      { code: "RETAIL", name: "Retail stores and strip centers", appetite: "accepted", sectionId: "2.4" },
      { code: "OTHER", name: "Any class not listed in this guide", appetite: "refer", sectionId: "2.5" },
    ],
    hazards: [
      { code: "AMMONIA", name: "Anhydrous ammonia refrigeration", appetite: "excluded", sectionId: "3.1" },
      { code: "EXPLOSIVES", name: "Explosives, fireworks or ammunition", appetite: "excluded", sectionId: "3.1" },
      { code: "LITHIUM", name: "Lithium battery manufacture, bulk storage or recycling", appetite: "excluded", sectionId: "3.1" },
      { code: "FOAM", name: "Foam or plastics manufacture", appetite: "excluded", sectionId: "3.1" },
      { code: "NIGHTCLUB", name: "Nightclubs and venues with pyrotechnics", appetite: "excluded", sectionId: "3.1" },
      { code: "SPRAY", name: "Spray finishing without a listed booth", appetite: "refer", sectionId: "3.2" },
      { code: "HOTWORK", name: "Uncontrolled hot work or welding", appetite: "refer", sectionId: "3.2" },
      { code: "VACANT", name: "Vacant or substantially unoccupied building", appetite: "refer", sectionId: "3.2" },
    ],
    states: { accepted: ACCEPTED_STATES, refer: REFER_STATES, sectionAccepted: "4.1", sectionRefer: "4.2", sectionExcluded: "4.3" },
    construction: [
      { code: 1, name: "Frame", appetite: "refer", aliases: ["frame", "wood frame", "wood-frame", "iso 1"] },
      { code: 2, name: "Joisted masonry", appetite: "accepted", aliases: ["joisted masonry", "jm", "iso 2"] },
      { code: 3, name: "Non-combustible", appetite: "preferred", aliases: ["non-combustible", "noncombustible", "non combustible", "nc", "iso 3"] },
      { code: 4, name: "Masonry non-combustible", appetite: "preferred", aliases: ["masonry non-combustible", "masonry noncombustible", "mnc", "iso 4"] },
      { code: 5, name: "Modified fire resistive", appetite: "preferred", aliases: ["modified fire resistive", "mfr", "iso 5"] },
      { code: 6, name: "Fire resistive", appetite: "preferred", aliases: ["fire resistive", "fr", "iso 6"] },
    ],
    constructionSection: "5.1",
    yearBuilt: { referBefore: 1970, sectionId: "5.2" },
    sprinklers: { requiredAboveLocationTiv: 10_000_000, sectionId: "5.3" },
    concentration: { referLocationTiv: 25_000_000, sectionId: "5.4" },
    loss: { years: 5, referClaimCount: 3, referSingleIncurred: o.referSingleIncurred, referLossRatio: 0.5, sectionId: "6.1" },
    discrepancy: { flagAbove: 0.005, referAbove: 0.1, sectionId: "7.2" },
    authority: { underwriterMax: 10_000_000, seniorMax: 50_000_000, sectionId: "8.1", exceptionSectionId: "8.2" },
  };
  const L = rules.loss, A = rules.authority;
  const byApp = (sec: string) => rules.industries.filter((i) => i.sectionId === sec).map((i) => [i.code, i.name, i.appetite[0].toUpperCase() + i.appetite.slice(1)]);
  const haz = (sec: string) => rules.hazards.filter((h) => h.sectionId === sec).map((h) => [h.code, h.name, h.appetite === "excluded" ? "Decline" : "Refer"]);

  const s = (id: string, title: string, page: number, body: string[], table?: GuideSection["table"]): GuideSection => ({ id, title, page, body, ...(table ? { table } : {}) });
  const sections: GuideSection[] = [
    s("1.1", "Purpose and how to use this guide", 3, [
      "This guide states which commercial property and general liability business Tarnfield wants to write, which business it will consider only after referral, and which business it does not write. It applies to every new submission received from an appointed broker.",
      "Read the sections in order for each submission: industry, hazards, territory, building, loss history, then authority. A submission is in appetite only when every section returns an accepted or preferred result.",
      "One referral result makes the submission a referral. One excluded result makes the submission a decline. A decline result always outranks a referral result, and a referral result always outranks an accepted result.",
      "The guide supports judgement and does not replace it. Every decision to quote, decline or refer is made and recorded by a named person with the required authority.",
    ]),
    s("1.2", "Target account profile", 4, [
      "Tarnfield writes mid-sized businesses in the United States, typically with total insured value between $1 million and $100 million and at least three years of continuous operation.",
      "The best accounts have an engaged owner, documented maintenance, sprinklered or non-combustible buildings, and a clean five-year loss record. Underwriter time should go to these accounts first.",
      "New ventures with less than three years of operation may be considered when the principals show relevant experience. Record the experience relied on in the rationale.",
    ]),
    s("2.1", "Accepted industries: manufacturing and printing", 5, [
      "Light manufacturing is a preferred class. Metalworking, machining, assembly and commercial printing are well understood and perform well when housekeeping is good.",
      "Furniture and finished wood products are accepted. Confirm dust collection, a listed spray booth for any finishing, and separation of lumber storage from ignition sources.",
      "Manufacturing in frame buildings is not an accepted combination under this section. See section 5.1.",
    ], { headers: ["Class", "Description", "Appetite"], rows: byApp("2.1") }),
    s("2.2", "Accepted industries: warehousing and distribution", 6, [
      "Dry warehousing, logistics and wholesale distribution are accepted. Storage above 12 feet needs in-rack or ESFR sprinkler protection, or a documented commodity review.",
      "Large property schedules are common in this class. Every location must appear on the schedule with its own values. Blanket values with no location breakdown are treated as incomplete.",
      "Cold storage is a referral class even when refrigeration is non-ammonia, because insulated panel construction burns quickly and stock is easily spoiled. Ammonia refrigeration is excluded under section 3.1.",
    ], { headers: ["Class", "Description", "Appetite"], rows: byApp("2.2") }),
    s("2.3", "Accepted industries: hospitality", 7, [
      "Hotels and limited-service lodging are accepted when every building with guest rooms is fully sprinklered and has interior corridors or two exits per floor.",
      "Full-service restaurants are accepted with a UL 300 compliant extinguishing system and a semi-annual hood cleaning contract.",
      "Entertainment venues, nightclubs and any use of pyrotechnics are excluded under section 3.1.",
    ], { headers: ["Class", "Description", "Appetite"], rows: byApp("2.3") }),
    s("2.4", "Accepted industries: office and retail", 8, [
      "Professional and medical offices are a preferred class. Confirm that no laboratory or surgical suite uses flammable gases in quantity.",
      "Retail stores and strip centers are accepted. Obtain a tenant list for multi-tenant buildings and check each tenant against section 3.1.",
    ], { headers: ["Class", "Description", "Appetite"], rows: byApp("2.4") }),
    s("2.5", "Classes not listed in this guide", 9, [
      "A class that does not appear in sections 2.1 to 2.4 is not automatically declined. It is a guide exception and must be referred under section 8.2.",
      "The referral must describe the operations, name the closest listed class, and explain how the exposure differs from it.",
    ], { headers: ["Class", "Description", "Appetite"], rows: byApp("2.5") }),
    s("3.1", "Excluded hazards", 10, [
      "Tarnfield does not write any submission where one of the hazards below is present at any scheduled location. The result is a decline whatever the industry, territory or loss record.",
      "Anhydrous ammonia refrigeration is excluded in any quantity. This applies to cold storage, food processing and ice manufacture. A plan to convert to another refrigerant does not change the result until the conversion is complete.",
      "The broker should receive a prompt and clear decline that names the hazard.",
    ], { headers: ["Hazard", "Description", "Result"], rows: haz("3.1") }),
    s("3.2", "Hazards that require referral", 11, [
      "The hazards below can be acceptable with the right controls. Each one is a guide exception and must be referred with evidence of the controls in place.",
      "Spray finishing in a listed and ventilated booth is not a referral hazard. Record the booth listing in the file.",
    ], { headers: ["Hazard", "Description", "Result"], rows: haz("3.2") }),
    s("4.1", "Accepted states", 12, [
      "Submissions with every scheduled location in the states below are within territory.",
      `Accepted states: ${ACCEPTED_STATES.join(", ")}.`,
      "Territory is tested for each location on the schedule, not only for the insured's mailing address.",
    ]),
    s("4.2", "States that require referral", 13, [
      "The states below carry wind, hail or convective storm exposure that needs a catastrophe review before terms are offered. Any location in these states makes the submission a referral.",
      `Referral states: ${REFER_STATES.join(", ")}.`,
      "Coastal locations within 25 miles of tidal water are referred in any state.",
    ]),
    s("4.3", "States outside territory", 14, [
      "Tarnfield is not licensed in states that do not appear in section 4.1 or 4.2, including California, Louisiana, Hawaii and Alaska. A submission with its principal operations in one of these states is declined.",
      "Where a small part of a larger schedule sits outside territory, the broker may resubmit with those locations removed.",
    ]),
    s("5.1", "Construction types", 15, [
      "Construction follows the ISO classes below. Classes 2 to 6 are accepted for every listed industry.",
      "Frame construction (ISO 1) is a guide exception for every industry. Any location with frame construction makes the submission a referral, whatever the size of the building or its share of insured value.",
      "Mitigating facts for the referral include full sprinkler protection, separation of 30 feet or more, and occupancy with low combustible load.",
    ], { headers: ["ISO", "Construction", "Result"], rows: rules.construction.map((c) => [String(c.code), c.name, c.appetite === "refer" ? "Refer" : "Accepted"]) }),
    s("5.2", "Building age", 16, [
      `Year built is required for every scheduled building. A building constructed before ${rules.yearBuilt.referBefore} is a guide exception and must be referred with the dates of roof, wiring, heating and plumbing updates.`,
      "A submission with any missing year built is incomplete. Do not estimate the year from the condition or style of the building.",
    ]),
    s("5.3", "Fire protection", 17, [
      `Any single location with total insured value above ${usd(rules.sprinklers.requiredAboveLocationTiv)} must be fully sprinklered. An unsprinklered location above this value is a guide exception and must be referred.`,
      "Sprinkler status is required for every scheduled building. Accept partial protection only with a sketch showing the protected areas.",
    ]),
    s("5.4", "Concentration of value", 18, [
      `A single location with total insured value above ${usd(rules.concentration.referLocationTiv)} is a guide exception and must be referred, so that capacity and reinsurance can be checked.`,
      "Buildings at the same address, or within 100 feet of each other, count as one location for this test.",
    ]),
    s("6.1", "Loss history: referral triggers", 19, [
      `Review ${L.years} years of loss runs from every carrier. Refer the submission when any one of these is true:`,
      `(a) ${L.referClaimCount} or more claims in the last ${L.years} years.`,
      `(b) Any single claim with total incurred above ${usd(L.referSingleIncurred)}.`,
      `(c) A ${L.years}-year loss ratio above ${L.referLossRatio * 100}%, measured as total incurred divided by total premium.`,
      "Count open and closed claims. Use total incurred, which is paid plus reserved. A loss trigger combined with an excluded hazard is a decline under section 3.1.",
    ]),
    s("7.1", "Minimum information for a decision", 20, [
      "A submission is complete when it has: named insured, mailing address, industry and operations, policy start date, a schedule of locations, and five years of loss runs or a signed no-loss statement.",
      "Each scheduled location needs an address, state, occupancy, construction, year built, square footage, sprinkler status and insured values. Request missing items from the broker in one message.",
    ]),
    s("8.1", "Authority to quote", 21, [
      "Authority is set by total insured value across all scheduled locations. The person who quotes must hold the authority below.",
      "Any underwriter may decline a submission that is outside this guide, or refer a submission upwards.",
    ], { headers: ["Role", "Total insured value", "Section"], rows: [
      ["Underwriter", `Up to and including ${usd(A.underwriterMax)}`, "8.1"],
      ["Senior Underwriter", `Above ${usd(A.underwriterMax)}, up to and including ${usd(A.seniorMax)}`, "8.1"],
      ["Chief Underwriting Officer", `Above ${usd(A.seniorMax)}`, "8.1"],
    ] }),
    s("8.2", "Guide exceptions and referral", 22, [
      "Any guide exception must be referred, whatever the total insured value. The referral goes to the next authority above the tier set by section 8.1. A referral at Chief Underwriting Officer level stays with the Chief Underwriting Officer.",
      "The referral must state the exception, the section it comes from, and the mitigating facts. The person who accepts an exception records why it is acceptable.",
      "Proposed changes to this guide are drafted by Underwriting, tested against the evaluation set, and approved by Compliance or the Chief Underwriting Officer before use. Each decision records the guide version in force at the time.",
    ]),
  ];
  // 7.2 shares page 20 with 7.1 in print, and is addressable on its own for citations.
  sections.splice(sections.findIndex((x) => x.id === "8.1"), 0, s("7.2", "Agreement between documents", 20, [
    `The schedule of values is the controlling record for total insured value. When it differs from the application by more than ${rules.discrepancy.flagAbove * 100}%, flag the difference and confirm the figure with the broker before terms are bound.`,
    `When it differs by more than ${rules.discrepancy.referAbove * 100}%, refer the submission.`,
  ]));
  return { version: o.version, title: "Commercial Property and General Liability Appetite Guide", effectiveDate: o.effectiveDate, pageCount: 22, sections, rules };
}

export const GUIDE_V20 = buildGuide({ version: "v2.0", effectiveDate: "2026-01-01", referSingleIncurred: 300_000 });
export const GUIDE_V21 = buildGuide({ version: "v2.1", effectiveDate: "2026-07-01", referSingleIncurred: 250_000 });
export const GUIDE_V22_DRAFT = buildGuide({ version: "v2.2", effectiveDate: "2027-02-01", referSingleIncurred: 200_000 });
export const section = (g: Guide, id: string) => g.sections.find((x) => x.id === id);
