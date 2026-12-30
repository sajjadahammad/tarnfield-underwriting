export type GuideTable = { headers: string[]; rows: string[][] };
export type GuideSection = { id: string; title: string; page: number; body: string[]; table?: GuideTable };
export type Appetite = "preferred" | "accepted" | "refer" | "excluded";
export type GuideRules = {
  industries: { code: string; name: string; appetite: Appetite; sectionId: string }[];
  hazards: { code: string; name: string; appetite: "refer" | "excluded"; sectionId: string }[];
  states: { accepted: string[]; refer: string[]; sectionAccepted: string; sectionRefer: string; sectionExcluded: string };
  construction: { code: number; name: string; appetite: Appetite; aliases: string[] }[];
  constructionSection: string;
  yearBuilt: { referBefore: number; sectionId: string };
  sprinklers: { requiredAboveLocationTiv: number; sectionId: string };
  concentration: { referLocationTiv: number; sectionId: string };
  loss: { years: number; referClaimCount: number; referSingleIncurred: number; referLossRatio: number; sectionId: string };
  discrepancy: { flagAbove: number; referAbove: number; sectionId: string };
  authority: { underwriterMax: number; seniorMax: number; sectionId: string; exceptionSectionId: string };
};
export type Guide = { version: string; title: string; effectiveDate: string; pageCount: number; sections: GuideSection[]; rules: GuideRules };
