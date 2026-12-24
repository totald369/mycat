import {
  activityLevelFromStep2Label,
  bodyTypeFromStep2Bcs,
  calculateCatCalories,
  genderOptionFromStep1Label,
  parseChipFoodLine,
  parseWeightKg,
  snackFrequencyFromStep3,
  validateBirthDate,
  validateAgeMonths,
  type CalculatorError,
  type CalculatorInput,
  type CalculatorSuccess,
  type FeedKindLabel,
  type FoodInput,
} from "@/lib/calculator";
import { isTreatFeed } from "@/lib/feedSafeValues";
import {
  readWizardState,
  type Step1Persist,
  type Step3ChipPersist,
  type WizardPersistState,
} from "@/lib/wizardStorage";

export type FeedCatalogItem = {
  id: string;
  apiId: string;
  label: string;
  displayLabel: string;
  kcalPer100g: number | null;
  feedKind?: string;
  servingGrams?: number | null;
  /** 검색·표시용 (API/CSV와 동기, 없으면 생략) */
  brand?: string | null;
  name?: string | null;
  nameKo?: string | null;
  category?: string | null;
  feedCondition?: string | null;
};

/** CSV display renames: Excellence, Ahn, &, dry/wet prefix; "ko (label)" uses inner label */
function feedLookupSignature(raw: string): string {
  let s = raw.trim();
  const open = s.lastIndexOf(" (");
  if (open >= 0 && s.endsWith(")")) {
    s = s.slice(open + 2, -1).trim();
  }
  s = s.replace(/^(습식|건식|간식)\//u, "");
  s = s.replace(/\uC5D1\uC124\uB7F0\uC2A4/gu, "");
  s = s.replace(/\uC564/gu, "");
  s = s.replace(/&/g, "");
  s = s.replace(/\s+/gu, "");
  return s;
}

export function findKcalPer100gForFeedLabel(
  namePart: string,
  items: FeedCatalogItem[],
): number | null {
  const t = namePart.trim();
  if (!t) return null;
  const byLabel = items.find((i) => i.label === t);
  if (
    byLabel?.kcalPer100g != null &&
    Number.isFinite(byLabel.kcalPer100g)
  ) {
    return byLabel.kcalPer100g;
  }
  const byDisp = items.find((i) => i.displayLabel === t);
  if (
    byDisp?.kcalPer100g != null &&
    Number.isFinite(byDisp.kcalPer100g)
  ) {
    return byDisp.kcalPer100g;
  }
  const want = feedLookupSignature(t);
  if (!want) return null;
  const loose = items.find((i) => {
    if (i.kcalPer100g == null || !Number.isFinite(i.kcalPer100g)) return false;
    const a = feedLookupSignature(i.label);
    const b = feedLookupSignature(i.displayLabel);
    return a === want || b === want;
  });
  return loose?.kcalPer100g ?? null;
}

function normalizeFeedKindLabel(raw: string | undefined): FeedKindLabel | null {
  if (!raw) return null;
  const x = raw.trim().toLowerCase();
  if (x === "건식" || x === "dry") return "건식";
  if (x === "습식" || x === "wet") return "습식";
  if (isTreatFeed({ feedKind: x })) return "간식";
  if (x === "기타") return "기타";
  return null;
}

function feedKindFromNamePart(namePart: string): FeedKindLabel | null {
  const t = namePart.trim();
  if (t.startsWith("습식/")) return "습식";
  if (t.startsWith("건식/")) return "건식";
  if (t.startsWith("간식/")) return "간식";
  return null;
}

export function findFeedKindForFeedLabel(
  namePart: string,
  items: FeedCatalogItem[],
): FeedKindLabel | null {
  const t = namePart.trim();
  if (!t) return null;

  const byLabel = items.find((i) => i.label === t);
  const fromLabel = normalizeFeedKindLabel(byLabel?.feedKind);
  if (fromLabel) return fromLabel;

  const byDisp = items.find((i) => i.displayLabel === t);
  const fromDisp = normalizeFeedKindLabel(byDisp?.feedKind);
  if (fromDisp) return fromDisp;

  const want = feedLookupSignature(t);
  if (want) {
    const loose = items.find((i) => {
      const a = feedLookupSignature(i.label);
      const b = feedLookupSignature(i.displayLabel);
      return a === want || b === want;
    });
    const fromLoose = normalizeFeedKindLabel(loose?.feedKind);
    if (fromLoose) return fromLoose;
  }

  return feedKindFromNamePart(t);
}

export function buildFoodsFromWizardChips(
  chipTexts: string[],
  items: FeedCatalogItem[],
): { foods: FoodInput[]; unmatched: string[] } {
  const foods: FoodInput[] = [];
  const unmatched: string[] = [];

  for (const text of chipTexts) {
    const parsed = parseChipFoodLine(text);
    if (!parsed) {
      unmatched.push(text);
      continue;
    }
    const kcal = findKcalPer100gForFeedLabel(parsed.namePart, items);
    if (kcal == null) {
      unmatched.push(parsed.namePart);
      continue;
    }
    const feedKind =
      findFeedKindForFeedLabel(parsed.namePart, items) ?? "건식";
    foods.push({
      kcalPer100g: kcal,
      amountG: parsed.amountG,
      timesPerDay: parsed.timesPerDay,
      feedKind,
    });
  }

  return { foods, unmatched };
}

export type ValidateWizardBeforeResultOptions = {
  /** Step3 화면의 최신 칩(로컬 state). 생략 시 저장소의 step3만 사용 */
  chips?: Step3ChipPersist[];
};

type BasicFields = Pick<Step1Persist,
  "name" | "birthDate" | "ageMode" | "ageYears" | "ageMonths" | "gender" | "weight"
>;
type BasicInput = Pick<CalculatorInput, "birthDate" | "ageMonths" | "genderOption" | "weightKg">;

export function validateWizardBasics(
  fields: BasicFields,
  refDate: Date = new Date(),
): { ok: true; input: BasicInput } | CalculatorError {
  if (!fields.name.trim()) {
    return { ok: false, error: "이름을 입력해 주세요." };
  }
  const genderOption = genderOptionFromStep1Label(fields.gender);
  if (!genderOption) {
    return { ok: false, error: "성별 및 중성화 여부를 선택해 주세요." };
  }
  let ageInput: Pick<BasicInput, "birthDate" | "ageMonths"> = { birthDate: fields.birthDate.trim() };
  if (fields.ageMode === "years" || fields.ageMode === "months") {
    const inYears = fields.ageMode === "years";
    const raw = (inYears ? fields.ageYears : fields.ageMonths)?.trim() ?? "";
    const amount = /^\d+$/u.test(raw) ? Number(raw) : NaN;
    if (inYears && (!Number.isSafeInteger(amount) || amount < 1 || amount > 40)) {
      return { ok: false, error: "만 나이를 1~40살 사이의 정수로 입력해 주세요. 1살 미만은 개월 수를 선택해 주세요." };
    }
    const age = validateAgeMonths(inYears ? amount * 12 : amount);
    if (!age.ok) return age;
    ageInput = { birthDate: "", ageMonths: age.ageMonths };
  } else {
    const date = validateBirthDate(fields.birthDate, refDate);
    if (!date.ok) return date;
  }
  const weightKg = parseWeightKg(fields.weight);
  if (weightKg == null) {
    return { ok: false, error: "현재 체중(kg)을 올바르게 입력해 주세요." };
  }
  return { ok: true, input: { ...ageInput, genderOption, weightKg } };
}

type WizardValidationError = CalculatorError & { correctionStep: 1 | 2 | 3 };

function validateWizard(
  w: WizardPersistState,
  options: ValidateWizardBeforeResultOptions | undefined,
  refDate: Date,
): { ok: true; input: Omit<CalculatorInput, "foods">; chips: Step3ChipPersist[] }
  | WizardValidationError {
  const basics = validateWizardBasics(w.step1, refDate);
  if (!basics.ok) return { ...basics, correctionStep: 1 };

  const bodyType = bodyTypeFromStep2Bcs(w.step2.bcs);
  if (!bodyType) {
    return {
      ok: false,
      error: "체형(BCS)을 선택해 주세요.",
      correctionStep: 2,
    };
  }
  const activityLevel = activityLevelFromStep2Label(w.step2.activity);
  if (!activityLevel) {
    return {
      ok: false,
      error: "활동량을 선택해 주세요.",
      correctionStep: 2,
    };
  }

  const snackFrequency = snackFrequencyFromStep3(w.step3.snack) ?? "none";

  const chips = options?.chips ?? w.step3.chips;
  if (chips.length === 0) {
    return {
      ok: false,
      error: "급여 사료를 한 가지 이상 추가해 주세요.",
      correctionStep: 3,
    };
  }

  const invalidChip = chips.find((chip) => !parseChipFoodLine(chip.text));
  if (invalidChip) {
    return {
      ok: false,
      error: `급여 항목을 확인해 주세요. (${invalidChip.text}) 급여량은 0g보다 크게, 하루 횟수는 1회 이상의 정수로 입력해 주세요.`,
      correctionStep: 3,
    };
  }

  if (chips.every((chip) => chip.text.trim().startsWith("간식/"))) {
    return {
      ok: false,
      error: "주식 사료를 한 가지 이상 추가해 주세요.",
      correctionStep: 3,
    };
  }

  return { ok: true, input: { ...basics.input, bodyType, activityLevel, snackFrequency }, chips };
}

export function validateWizardBeforeResult(
  options?: ValidateWizardBeforeResultOptions,
  refDate: Date = new Date(),
): { ok: true } | WizardValidationError {
  return validateWizard(readWizardState(), options, refDate);
}

export type WizardCalorieOutput =
  | CalculatorSuccess
  | WizardValidationError;

export function computeCaloriesWithWizard(
  catalog: FeedCatalogItem[],
  refDate: Date = new Date(),
): WizardCalorieOutput {
  return computeCaloriesForWizard(readWizardState(), catalog, refDate);
}

export function computeCaloriesForWizard(
  wizard: WizardPersistState,
  catalog: FeedCatalogItem[],
  refDate: Date = new Date(),
): WizardCalorieOutput {
  const validation = validateWizard(wizard, undefined, refDate);
  if (!validation.ok) return validation;
  const chipTexts = validation.chips.map((c) => c.text);
  const { foods, unmatched } = buildFoodsFromWizardChips(chipTexts, catalog);
  if (unmatched.length > 0) {
    const names = unmatched.slice(0, 5).join(", ");
    const remaining = unmatched.length > 5 ? ` 외 ${unmatched.length - 5}개` : "";
    return {
      ok: false,
      error: `칼로리를 확인할 수 없는 급여 항목이 있어요. (${names}${remaining}) 급여 정보에서 사료를 다시 검색해 선택해 주세요.`,
      correctionStep: 3,
    };
  }

  const output = calculateCatCalories({ ...validation.input, foods }, refDate);
  return output.ok ? output : { ...output, correctionStep: 3 };
}

export function formatKcal(n: number): string {
  if (!Number.isFinite(n)) return "—";
  return `${Math.round(n)}kcal`;
}

export type IntakeCompositionItem = {
  label: string;
  calories: number;
};

/** 결과 화면: 권장 대비 한 줄 해석 */
export function calorieIntakeStatusSentence(
  success: CalculatorSuccess,
): string {
  if (success.diffPercent >= -5 && success.diffPercent <= 5) {
    return "권장량에 맞게 먹고 있어요.";
  }
  const pct = Math.abs(success.diffPercent).toFixed(1);
  if (success.diffPercent < 0) {
    return `권장량보다 ${pct}% 적게 먹고 있어요.`;
  }
  return `권장량보다 ${pct}% 많이 먹고 있어요.`;
}

const RESULT_TAGLINE_ACTION: Record<CalculatorSuccess["status"], string> = {
  balanced: "지금 급여량을 유지해주세요.",
  slightly_high: "급여량을 줄여주세요.",
  high: "급여량을 줄여주세요.",
  slightly_low: "급여량을 늘려주세요.",
  low: "급여량을 늘려주세요.",
};

/** 결과 화면 헤드라인 아래 2줄 (권장 대비 + 기존 안내) */
export function resultTaglineLines(
  success: CalculatorSuccess,
): readonly [string, string] {
  return [
    calorieIntakeStatusSentence(success),
    RESULT_TAGLINE_ACTION[success.status],
  ];
}

/** 결과 화면: 건식·습식·간식 칩용 (0kcal 항목 제외) */
export function calorieIntakeComposition(
  success: CalculatorSuccess,
): IntakeCompositionItem[] {
  return [
    { label: "건식", calories: success.dryFoodCalories },
    { label: "습식", calories: success.wetFoodCalories },
    { label: "간식", calories: success.snackCalories },
  ].filter((item) => Math.round(item.calories) > 0);
}

/** 피그마 계산결과: 이모지 포함 한 줄 타이틀 */
const STATUS_HEADLINE: Record<CalculatorSuccess["status"], string> = {
  balanced: "균형잡힌 식사❤️",
  slightly_high: "배불러요 🤮",
  high: "배불러요 🤮",
  slightly_low: "배고파요.. 😭",
  low: "배고파요.. 😭",
};

/** 부가 설명(필요 시) — 결과 화면 부제와 동일 메시지 */
const STATUS_BODY: Record<CalculatorSuccess["status"], string> = {
  balanced:
    "적절한 양의 사료를 먹고 있어요! 지금 급여량을 유지해주세요.",
  slightly_high:
    "많은 양의 사료를 먹고 있어요! 급여량을 줄여주세요.",
  high: "많은 양의 사료를 먹고 있어요! 급여량을 줄여주세요.",
  slightly_low:
    "적은 양의 사료를 먹고 있어요! 급여량을 늘려주세요.",
  low: "적은 양의 사료를 먹고 있어요! 급여량을 늘려주세요.",
};

export function statusHeadline(status: CalculatorSuccess["status"]): string {
  return STATUS_HEADLINE[status];
}

export function statusBodyText(status: CalculatorSuccess["status"]): string {
  return STATUS_BODY[status];
}
