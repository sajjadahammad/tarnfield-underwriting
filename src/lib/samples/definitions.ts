import type { EvalExpected } from "@/db/schema";

export type SampleLocation = {
  address: string; city: string; state: string; occupancy: string; construction: string; yearBuilt: number | null;
  sqft: number; sprinklered: "Yes" | "No"; building: number; contents: number; bi: number;
};
export type SampleClaim = { date: string; type: string; status: "Closed" | "Open"; paid: number; reserved: number; note: string };
export type Sample = {
  key: string; folder: string; insured: string; address: string; state: string; industry: string; operations: string;
  established: number; revenue: number; broker: { firm: string; contact: string; email: string; phone: string };
  start: string; end: string; appTiv: number; hazards: string; priorCarrier: string; premium5: number;
  claims: SampleClaim[]; locations: SampleLocation[]; receivedAt: string; subject: string; note: string[];
  /** Each broker lays out its schedule differently, which is what the SOV agent has to cope with. */
  sov: { file: string; sheet: string; titleRows: string[]; headers: string[]; order: (keyof SampleLocation | "no" | "total")[]; totalRow: boolean };
  files: { application: string; note: string; lossRuns: string };
  expected: EvalExpected;
  reply?: { subject: string; body: string; sovFile: string; years: number[] };
};
export const locTiv = (l: SampleLocation) => l.building + l.contents + l.bi;
export const sovTiv = (s: Sample) => s.locations.reduce((n, l) => n + locTiv(l), 0);

const BROKERS = {
  halden: { firm: "Halden Brokerage", contact: "Marcus Oyelaran", email: "m.oyelaran@haldenbrokerage.example", phone: "(614) 555-0142" },
  pike: { firm: "Pike and Lowe", contact: "Joanna Pike", email: "jpike@pikeandlowe.example", phone: "(336) 555-0117" },
  westmere: { firm: "Westmere Insurance", contact: "Theo Brandt", email: "tbrandt@westmere.example", phone: "(317) 555-0188" },
  carrow: { firm: "Carrow Partners", contact: "Simone Achterberg", email: "simone@carrowpartners.example", phone: "(404) 555-0163" },
  orchard: { firm: "Orchard Risk", contact: "Dale Whitcombe", email: "dale@orchardrisk.example", phone: "(616) 555-0109" },
};
const STD: Sample["sov"]["order"] = ["no", "address", "city", "state", "occupancy", "construction", "yearBuilt", "sqft", "sprinklered", "building", "contents", "bi", "total"];
const L = (address: string, city: string, state: string, occupancy: string, construction: string, yearBuilt: number | null, sqft: number, sprinklered: "Yes" | "No", building: number, contents: number, bi: number): SampleLocation =>
  ({ address, city, state, occupancy, construction, yearBuilt, sqft, sprinklered, building, contents, bi });

/** 32 warehouses with exact, reproducible values that sum to $42,800,000. */
function meridianLocations(): SampleLocation[] {
  const sites: [string, string, string][] = [
    ["2200 Commerce Pkwy", "Columbus", "OH"], ["415 Dock St", "Cincinnati", "OH"], ["88 Terminal Rd", "Toledo", "OH"], ["1910 Lakeside Ave", "Cleveland", "OH"], ["640 Freight Way", "Dayton", "OH"], ["31 Canal Rd", "Akron", "OH"],
    ["7100 W Morris St", "Indianapolis", "IN"], ["1250 Airport Expy", "Fort Wayne", "IN"], ["902 Riverport Dr", "Evansville", "IN"], ["55 Rail Spur Ln", "Gary", "IN"], ["3300 Innovation Dr", "Plainfield", "IN"], ["18 Depot Ct", "Lafayette", "IN"],
    ["4801 Preston Hwy", "Louisville", "KY"], ["2700 Global Way", "Hebron", "KY"], ["119 Distribution Blvd", "Lexington", "KY"], ["640 Bluegrass Pkwy", "Elizabethtown", "KY"], ["75 Barge Ln", "Paducah", "KY"],
    ["3915 E Shelby Dr", "Memphis", "TN"], ["1440 Heil Quaker Blvd", "La Vergne", "TN"], ["600 Volunteer Dr", "Chattanooga", "TN"], ["28 Mill Yard Rd", "Knoxville", "TN"], ["510 Interchange Dr", "Jackson", "TN"],
    ["1 Gateway Commerce Ctr", "Edwardsville", "IL"], ["2450 Internationale Pkwy", "Woodridge", "IL"], ["780 Rock Run Dr", "Joliet", "IL"], ["39 Prairie Ln", "Rockford", "IL"], ["1605 Riverfront Dr", "Peoria", "IL"],
    ["4400 Carlisle Pike", "Mechanicsburg", "PA"], ["215 Logistics Dr", "Shippensburg", "PA"], ["67 Lehigh St", "Allentown", "PA"], ["900 Steel St", "Pittsburgh", "PA"], ["12 Orchard Hill Rd", "Hazleton", "PA"],
  ];
  const kinds = ["Masonry Non-Combustible", "Non-Combustible", "Joisted Masonry", "Modified Fire Resistive"];
  const locs = sites.map(([a, c, s], i) => {
    const size = 38 + ((i * 7) % 23);
    return L(a, c, s, i % 5 === 3 ? "Cross-dock terminal" : "Dry warehouse", kinds[(i * 3) % 4], 1978 + ((i * 11) % 44), size * 1000, i % 9 === 4 ? "No" : "Yes", size * 14_000, size * 9_000, size * 3_500);
  });
  const diff = 42_800_000 - locs.reduce((n, l) => n + locTiv(l), 0);
  const each = Math.trunc(diff / locs.length / 1000) * 1000;
  locs.forEach((l) => { l.contents += each; });
  locs[0].contents += diff - each * locs.length;
  return locs;
}

const tollandLocations = () => [
  L("1480 Furnace Creek Rd", "High Point", "NC", "Furniture assembly and finishing", "Masonry Non-Combustible", 1994, 62_000, "Yes", 2_350_000, 1_240_000, 610_000),
  L("212 Lumber St", "Thomasville", "NC", "Finished goods warehouse", "Joisted Masonry", 1987, 41_000, "Yes", 1_180_000, 820_000, 200_000),
];

export const SAMPLES: Sample[] = [
  {
    key: "delmar", folder: "delmar-print-works", insured: "Delmar Print Works", address: "1120 Foundry Avenue, Columbus, OH 43215", state: "OH",
    industry: "Commercial printing", operations: "Sheet-fed and web offset commercial printing, folding carton and bindery work for regional publishers and food brands. UV and water-based inks. No solvent-based gravure.",
    established: 1986, revenue: 31_500_000, broker: BROKERS.halden, start: "2027-02-01", end: "2028-02-01", appTiv: 18_400_000, hazards: "None. Solvent wash-up stored in a listed flammable liquids cabinet.",
    priorCarrier: "Midland Mutual", premium5: 412_000,
    claims: [{ date: "2024-03-18", type: "Water damage", status: "Closed", paid: 86_500, reserved: 0, note: "Burst sprinkler main over bindery, main replaced" }],
    locations: [
      L("1120 Foundry Ave", "Columbus", "OH", "Offset printing plant", "Masonry Non-Combustible", null, 96_000, "Yes", 5_200_000, 3_100_000, 1_300_000),
      L("780 Paper Mill Rd", "Dayton", "OH", "Bindery and carton converting", "Joisted Masonry", null, 58_000, "Yes", 3_050_000, 1_900_000, 750_000),
      L("45 Commerce Ct", "Toledo", "OH", "Paper stock warehouse", "Non-Combustible", null, 44_000, "Yes", 1_700_000, 1_150_000, 250_000),
    ],
    receivedAt: "2026-12-28T14:12:00Z", subject: "New submission: Delmar Print Works, eff. 2/1/2027",
    note: ["Please find attached our submission for Delmar Print Works, a long-standing commercial printer with three Ohio locations.", "The account is well run, fully sprinklered, and has had one water damage claim in five years. The incumbent is offering renewal, so an early indication would help us.", "We are targeting a package for property and general liability."],
    sov: { file: "Delmar_SOV.xlsx", sheet: "SOV", titleRows: ["Delmar Print Works - Schedule of Values", "Prepared by Halden Brokerage"], headers: ["Loc #", "Street Address", "City", "State", "Occupancy", "Construction", "Year Built", "Sq Ft", "Sprinklered", "Building Value", "Contents Value", "Business Income", "Total Insured Value"], order: STD, totalRow: true },
    files: { application: "Delmar_Application.pdf", note: "Delmar_Covering_Note.pdf", lossRuns: "Delmar_Loss_Runs.pdf" },
    expected: { fields: { insured_name: "Delmar Print Works", state: "OH", policy_start_date: "2027-02-01", broker_firm: "Halden Brokerage", application_tiv: 18_400_000 }, locationCount: 3, tiv: 18_400_000, claimsCount: 1, missing: ["location.year_built"], discrepancy: false, clearance: "clear", recommendation: "quote", authority: "senior_underwriter", citedSections: ["2.1", "6.1"] },
    reply: {
      subject: "Delmar Print Works - year built for all three locations",
      body: "Hi,\n\nThanks for the quick turnaround. The year built for each building is on the revised schedule attached:\n\nLoc 1, 1120 Foundry Ave: 1988\nLoc 2, 780 Paper Mill Rd: 1996\nLoc 3, 45 Commerce Ct: 2004\n\nNothing else on the schedule has changed.\n\nBest,\nMarcus Oyelaran\nHalden Brokerage",
      sovFile: "Delmar_SOV_rev2.xlsx", years: [1988, 1996, 2004],
    },
  },
  {
    key: "tolland-pike", folder: "tolland-furniture-pike-and-lowe", insured: "Tolland Furniture Co.", address: "1480 Furnace Creek Road, High Point, NC 27260", state: "NC",
    industry: "Furniture manufacturing", operations: "Assembly, upholstery and finishing of residential furniture from purchased components. Finishing in a listed, ventilated spray booth. Central dust collection with spark detection.",
    established: 1978, revenue: 14_200_000, broker: BROKERS.pike, start: "2027-01-08", end: "2028-01-08", appTiv: 6_400_000, hazards: "Spray finishing in one UL-listed booth with interlocked ventilation.",
    priorCarrier: "Piedmont Casualty", premium5: 168_000, claims: [], locations: tollandLocations(),
    receivedAt: "2026-12-29T13:05:00Z", subject: "URGENT - Tolland Furniture Co. - effective 1/8/2027",
    note: ["Tolland Furniture's incumbent has withdrawn from the class and cover ends on January 8, 2027, so we need terms quickly.", "The account has no losses in five years. Both buildings are sprinklered and the finishing booth is UL listed.", "We hold the broker of record letter dated December 14, 2026."],
    sov: { file: "Tolland_SOV_PL.xlsx", sheet: "Locations", titleRows: ["TOLLAND FURNITURE CO."], headers: ["No.", "Address", "City", "ST", "Use", "Const. Type", "Yr Built", "Area (SF)", "Sprinklers?", "Building RCV", "Contents RCV", "BI/EE", "TIV"], order: STD, totalRow: true },
    files: { application: "Tolland_Application_PL.pdf", note: "Tolland_Covering_Note_PL.pdf", lossRuns: "Tolland_Loss_Runs_PL.pdf" },
    expected: { fields: { insured_name: "Tolland Furniture Co.", state: "NC", policy_start_date: "2027-01-08", broker_firm: "Pike and Lowe", application_tiv: 6_400_000 }, locationCount: 2, tiv: 6_400_000, claimsCount: 0, missing: [], discrepancy: false, clearance: "clear", recommendation: "quote", authority: "underwriter", citedSections: ["2.1", "6.1"] },
  },
  {
    key: "meridian", folder: "meridian-logistics", insured: "Meridian Logistics & Warehousing", address: "7100 West Morris Street, Indianapolis, IN 46241", state: "IN",
    industry: "Dry warehousing and logistics", operations: "Third-party dry warehousing, cross-docking and regional distribution of packaged consumer goods. No refrigerated, hazardous or lithium battery storage.",
    established: 1999, revenue: 118_000_000, broker: BROKERS.westmere, start: "2027-01-22", end: "2028-01-22", appTiv: 41_900_000, hazards: "None. No hazardous materials accepted under warehouse receipts.",
    priorCarrier: "Continental Fire", premium5: 1_340_000,
    claims: [
      { date: "2023-07-02", type: "Wind damage", status: "Closed", paid: 64_200, reserved: 0, note: "Roof membrane, Evansville" },
      { date: "2025-02-11", type: "Forklift impact", status: "Closed", paid: 38_900, reserved: 0, note: "Rack collapse, Joliet" },
    ],
    locations: meridianLocations(),
    receivedAt: "2026-12-29T09:40:00Z", subject: "Meridian Logistics & Warehousing - 32 location schedule attached",
    note: ["Attached is the submission for Meridian Logistics & Warehousing, a regional dry warehousing operator with 32 locations across six states.", "The schedule of values is in the attached workbook. Values were refreshed in December after a contents appraisal.", "Two attritional claims in five years, both closed."],
    sov: { file: "Meridian_SOV_32_Locations.xlsx", sheet: "Property Schedule", titleRows: ["Meridian Logistics & Warehousing", "Statement of Values - December 2026 appraisal", "All values in USD, replacement cost"], headers: ["Site ID", "State", "City", "Street", "Occupancy Description", "ISO Construction", "Built", "Gross SF", "Sprk (Y/N)", "Bldg RC", "Stock & Contents", "Business Interruption", "Site Total"], order: ["no", "state", "city", "address", "occupancy", "construction", "yearBuilt", "sqft", "sprinklered", "building", "contents", "bi", "total"], totalRow: true },
    files: { application: "Meridian_Application.pdf", note: "Meridian_Covering_Note.pdf", lossRuns: "Meridian_Loss_Runs.pdf" },
    expected: { fields: { insured_name: "Meridian Logistics & Warehousing", state: "IN", policy_start_date: "2027-01-22", broker_firm: "Westmere Insurance", application_tiv: 41_900_000 }, locationCount: 32, tiv: 42_800_000, claimsCount: 2, missing: [], discrepancy: true, clearance: "existing_account", recommendation: "quote", authority: "senior_underwriter", citedSections: ["2.2", "7.2"] },
  },
  {
    key: "benning", folder: "benning-hospitality", insured: "Benning Hospitality Group", address: "300 Peachtree Center Avenue, Atlanta, GA 30303", state: "GA",
    industry: "Hotels and lodging", operations: "Owns and operates four full-service and limited-service hotels with on-site restaurants. No nightclub or live entertainment venues.",
    established: 2004, revenue: 52_600_000, broker: BROKERS.carrow, start: "2027-03-01", end: "2028-03-01", appTiv: 64_500_000, hazards: "Commercial cooking with UL 300 systems and semi-annual hood cleaning.",
    priorCarrier: "Southern Atlantic", premium5: 1_910_000,
    claims: [
      { date: "2022-08-09", type: "Kitchen fire", status: "Closed", paid: 148_000, reserved: 0, note: "Hood system operated, Nashville" },
      { date: "2023-11-27", type: "Water damage", status: "Closed", paid: 92_300, reserved: 0, note: "Guest floor pipe failure, Atlanta" },
      { date: "2024-06-14", type: "Slip and fall", status: "Closed", paid: 41_750, reserved: 0, note: "Pool deck, Charlotte" },
      { date: "2025-09-30", type: "Water damage", status: "Open", paid: 55_000, reserved: 60_000, note: "Roof drain backup, Savannah" },
    ],
    locations: [
      L("300 Peachtree Center Ave", "Atlanta", "GA", "Full-service hotel", "Fire Resistive", 1998, 188_000, "Yes", 16_400_000, 2_900_000, 3_200_000),
      L("41 Rutledge Hill", "Nashville", "TN", "Full-service hotel", "Fire Resistive", 2006, 142_000, "Yes", 13_100_000, 2_200_000, 2_700_000),
      L("900 S Tryon St", "Charlotte", "NC", "Limited-service hotel", "Modified Fire Resistive", 2012, 104_000, "Yes", 9_800_000, 1_600_000, 1_900_000),
      L("17 Montgomery Sq", "Savannah", "GA", "Limited-service hotel", "Masonry Non-Combustible", 2001, 86_000, "Yes", 7_900_000, 1_300_000, 1_500_000),
    ],
    receivedAt: "2026-12-26T16:22:00Z", subject: "Benning Hospitality Group - 4 hotels - 3/1/2027",
    note: ["We are pleased to present Benning Hospitality Group, owner and operator of four hotels in Georgia, Tennessee and North Carolina.", "There have been four claims in the period. The insured has since replaced domestic water risers at the Atlanta property and put a leak detection program in place.", "The Savannah claim remains open with a small reserve."],
    sov: { file: "Benning_SOV.xlsx", sheet: "SOV 2027", titleRows: ["Benning Hospitality Group", "Schedule of Values"], headers: ["Loc", "Property Address", "City", "State", "Occupancy", "Construction Class", "Year Built", "Square Feet", "Sprinklered", "Building", "FF&E / Contents", "Loss of Income", "TIV"], order: STD, totalRow: true },
    files: { application: "Benning_Application.pdf", note: "Benning_Covering_Note.pdf", lossRuns: "Benning_Loss_Runs.pdf" },
    expected: { fields: { insured_name: "Benning Hospitality Group", state: "GA", policy_start_date: "2027-03-01", broker_firm: "Carrow Partners", application_tiv: 64_500_000 }, locationCount: 4, tiv: 64_500_000, claimsCount: 4, missing: [], discrepancy: false, clearance: "clear", recommendation: "refer", authority: "cuo", citedSections: ["6.1"] },
  },
  {
    key: "orrin", folder: "orrin-cold-storage", insured: "Orrin Cold Storage", address: "2650 South Harbor Drive, Milwaukee, WI 53207", state: "WI",
    industry: "Cold storage warehousing", operations: "Public refrigerated and frozen warehousing for dairy and meat processors. Two-stage anhydrous ammonia refrigeration plant with 14,000 lb system charge.",
    established: 1991, revenue: 22_400_000, broker: BROKERS.halden, start: "2027-02-15", end: "2028-02-15", appTiv: 22_600_000, hazards: "Anhydrous ammonia refrigeration, 14,000 lb charge, in both buildings.",
    priorCarrier: "Great Lakes Indemnity", premium5: 655_000,
    claims: [{ date: "2023-05-21", type: "Stock spoilage", status: "Closed", paid: 118_400, reserved: 0, note: "Compressor failure" }],
    locations: [
      L("2650 S Harbor Dr", "Milwaukee", "WI", "Frozen storage, ammonia plant", "Masonry Non-Combustible", 1991, 128_000, "Yes", 8_900_000, 4_100_000, 1_500_000),
      L("610 Dairy Ln", "Green Bay", "WI", "Refrigerated storage, ammonia plant", "Non-Combustible", 2003, 74_000, "Yes", 5_000_000, 2_300_000, 800_000),
    ],
    receivedAt: "2026-12-27T11:48:00Z", subject: "Orrin Cold Storage - property and GL submission",
    note: ["Attached is Orrin Cold Storage, a two-building refrigerated warehouse operator in Wisconsin.", "The insured maintains a full process safety management program for its ammonia systems.", "One spoilage claim in the last five years."],
    sov: { file: "Orrin_SOV.xlsx", sheet: "SOV", titleRows: ["Orrin Cold Storage - Schedule of Values", "Prepared by Halden Brokerage"], headers: ["Loc #", "Street Address", "City", "State", "Occupancy", "Construction", "Year Built", "Sq Ft", "Sprinklered", "Building Value", "Contents Value", "Business Income", "Total Insured Value"], order: STD, totalRow: true },
    files: { application: "Orrin_Application.pdf", note: "Orrin_Covering_Note.pdf", lossRuns: "Orrin_Loss_Runs.pdf" },
    expected: { fields: { insured_name: "Orrin Cold Storage", state: "WI", policy_start_date: "2027-02-15", broker_firm: "Halden Brokerage", application_tiv: 22_600_000 }, locationCount: 2, tiv: 22_600_000, claimsCount: 1, missing: [], discrepancy: false, clearance: "clear", recommendation: "decline", authority: "senior_underwriter", citedSections: ["3.1"] },
  },
  {
    key: "kessler", folder: "kessler-machine-shop", insured: "Kessler Machine Shop", address: "88 Tannery Road, Grand Rapids, MI 49503", state: "MI",
    industry: "Machine shop", operations: "CNC machining and light fabrication of metal components for office furniture and medical equipment makers. Hot work under permit in a separated bay.",
    established: 1969, revenue: 9_800_000, broker: BROKERS.orchard, start: "2027-01-29", end: "2028-01-29", appTiv: 8_200_000, hazards: "Permit-controlled hot work in a separated bay with fire watch.",
    priorCarrier: "Lakeshore Mutual", premium5: 196_000,
    claims: [{ date: "2022-10-05", type: "Equipment breakdown", status: "Closed", paid: 27_600, reserved: 0, note: "CNC spindle failure" }],
    locations: [
      L("88 Tannery Rd", "Grand Rapids", "MI", "CNC machine shop", "Masonry Non-Combustible", 1984, 46_000, "Yes", 2_900_000, 2_600_000, 700_000),
      L("94 Tannery Rd", "Grand Rapids", "MI", "Tooling storage and offices", "Wood Frame", 1976, 15_000, "Yes", 1_200_000, 650_000, 150_000),
    ],
    receivedAt: "2026-12-28T18:31:00Z", subject: "Kessler Machine Shop - submission for 1/29/2027",
    note: ["Kessler is a family-owned machine shop in Grand Rapids with two adjacent buildings.", "The second building, used for tooling storage and offices, is wood frame. It is fully sprinklered and 40 feet from the main shop.", "One small equipment claim in five years."],
    sov: { file: "Kessler_SOV.xlsx", sheet: "Sheet1", titleRows: ["Kessler Machine Shop SOV"], headers: ["#", "Address", "City", "State", "Occupancy", "Construction", "Year", "SF", "Sprink.", "Bldg", "BPP", "BI", "Total"], order: STD, totalRow: false },
    files: { application: "Kessler_Application.pdf", note: "Kessler_Covering_Note.pdf", lossRuns: "Kessler_Loss_Runs.pdf" },
    expected: { fields: { insured_name: "Kessler Machine Shop", state: "MI", policy_start_date: "2027-01-29", broker_firm: "Orchard Risk", application_tiv: 8_200_000 }, locationCount: 2, tiv: 8_200_000, claimsCount: 1, missing: [], discrepancy: false, clearance: "clear", recommendation: "refer", authority: "senior_underwriter", citedSections: ["5.1"] },
  },
  {
    key: "tolland-carrow", folder: "tolland-furniture-carrow-partners", insured: "Tolland Furniture Company", address: "1480 Furnace Creek Rd., High Point, NC 27260", state: "NC",
    industry: "Furniture manufacturing", operations: "Residential furniture assembly, upholstery and finishing. Finishing is done in a UL-listed ventilated spray booth.",
    established: 1978, revenue: 14_200_000, broker: BROKERS.carrow, start: "2027-01-08", end: "2028-01-08", appTiv: 6_400_000, hazards: "Spray finishing in a UL-listed booth.",
    priorCarrier: "Piedmont Casualty", premium5: 168_000, claims: [], locations: tollandLocations(),
    receivedAt: "2026-12-30T10:18:00Z", subject: "Tolland Furniture Company - property / GL, effective January 8",
    note: ["Carrow Partners has been asked by Tolland Furniture Company to approach the market for its January 8 renewal.", "The insured has a clean loss record and two sprinklered buildings.", "Please confirm that you can work with us on this account."],
    sov: { file: "Tolland_SOV_CP.xlsx", sheet: "SOV", titleRows: ["Tolland Furniture Company", "Schedule of Values"], headers: ["Loc", "Property Address", "City", "State", "Occupancy", "Construction Class", "Year Built", "Square Feet", "Sprinklered", "Building", "Contents", "Loss of Income", "TIV"], order: STD, totalRow: true },
    files: { application: "Tolland_Application_CP.pdf", note: "Tolland_Covering_Note_CP.pdf", lossRuns: "Tolland_Loss_Runs_CP.pdf" },
    expected: { fields: { insured_name: "Tolland Furniture Company", state: "NC", policy_start_date: "2027-01-08", broker_firm: "Carrow Partners", application_tiv: 6_400_000 }, locationCount: 2, tiv: 6_400_000, claimsCount: 0, missing: [], discrepancy: false, clearance: "competing_broker", recommendation: "quote", authority: "underwriter", citedSections: ["2.1", "6.1"] },
  },
];
export const sampleByKey = (k: string | null | undefined) => SAMPLES.find((s) => s.key === k);

export const SEED_ACCOUNTS = [
  { id: "ACC-10021", name: "Meridian Logistics & Warehousing", state: "IN", status: "Lapsed", policyNumber: "POL-2021-0388", brokerFirm: "Westmere Insurance", effectiveDate: "2021-01-22" },
  { id: "ACC-10044", name: "Ashcombe Dental Partners", state: "PA", status: "Active", policyNumber: "POL-2026-0412", brokerFirm: "Orchard Risk", effectiveDate: "2026-04-01" },
  { id: "ACC-10052", name: "Fenwick Tool & Die", state: "MI", status: "Active", policyNumber: "POL-2026-0197", brokerFirm: "Orchard Risk", effectiveDate: "2026-02-15" },
  { id: "ACC-10067", name: "Larkhill Packaging", state: "OH", status: "Active", policyNumber: "POL-2026-0533", brokerFirm: "Halden Brokerage", effectiveDate: "2026-06-01" },
  { id: "ACC-10071", name: "Delmar Bakery Supply", state: "MD", status: "Active", policyNumber: "POL-2025-0871", brokerFirm: "Pike and Lowe", effectiveDate: "2026-09-10" },
  { id: "ACC-10083", name: "Stratton Self Storage", state: "KY", status: "Active", policyNumber: "POL-2026-0644", brokerFirm: "Westmere Insurance", effectiveDate: "2026-08-01" },
  { id: "ACC-10090", name: "Quayside Inns", state: "GA", status: "Cancelled", policyNumber: "POL-2024-0215", brokerFirm: "Carrow Partners", effectiveDate: "2024-05-01" },
];

export const SEED_USERS: { id: string; name: string; role: "assistant" | "underwriter" | "senior_underwriter" | "cuo" | "compliance"; specialties: string[] }[] = [
  ...["Priya Raman", "Owen Castellano", "Bea Lindqvist", "Jamal Whitaker", "Nora Feeney", "Luis Arroyo", "Hannah Voss", "Teddy Okafor", "Mina Sorensen"].map((name, i) => ({ id: `ast-${i + 1}`, name, role: "assistant" as const, specialties: [] })),
  ...([["Claire Donnelly", ["MFG"]], ["Raj Patel", ["PRINT", "MFG"]], ["Ingrid Holm", ["WHSE", "WHOLESALE"]], ["Marcus Bell", ["RETAIL", "OFFICE"]], ["Yuki Tanabe", ["HOSP"]], ["Colin Abara", ["MFG"]], ["Dina Petrov", ["OFFICE"]], ["Sam Ridley", ["WHSE"]], ["Alma Reyes", ["RETAIL", "HOSP"]]] as [string, string[]][]).map(([name, specialties], i) => ({ id: `uw-${i + 1}`, name, role: "underwriter" as const, specialties })),
  ...([["Gordon Blythe", ["PRINT", "MFG"]], ["Farah Nasser", ["WHSE", "WHOLESALE"]], ["Elliot Crane", ["HOSP"]], ["Judith Mbeki", ["MFG"]], ["Peter Vance", ["OFFICE", "RETAIL"]]] as [string, string[]][]).map(([name, specialties], i) => ({ id: `sr-${i + 1}`, name, role: "senior_underwriter" as const, specialties })),
  { id: "cuo-1", name: "Rosalind Achebe", role: "cuo", specialties: [] },
  { id: "cmp-1", name: "Victor Lindgren", role: "compliance", specialties: [] },
];
/** One person per role gets a password when the demo is seeded. */
export const DEMO_SIGN_INS = ["ast-1", "uw-1", "sr-1", "cuo-1", "cmp-1"];
export const staffEmail = (name: string) => `${name.toLowerCase().replace(/\s+/g, ".")}@tarnfield.example`;
