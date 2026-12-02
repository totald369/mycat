/**
 * 고양이 급여 권장 칼로리·실제 섭취 비교 계산 (RER × 요인).
 */

export type GenderOption =
  | "male_intact"
  | "male_neutered"
  | "female_intact"
  | "female_neutered";

export type BodyType =
  | "very_thin"
  | "thin"
  | "normal"
  | "overweight"
  | "obese";

export type ActivityLevel = "low" | "normal" | "high";

export type SnackFrequency =
  | "none"
  | "daily"
  | "weekly_2_3"
  | "weekly_less_than_1";

export type FeedKindLabel = "건식" | "습식" | "간식" | "기타";

export type FoodInput = {
  kcalPer100g: number;
  amountG: number;
  timesPerDay: number;
  feedKind?: FeedKindLabel;
};

export type CalculatorInput = {
  /** YYYY-MM-DD */
  birthDate: string;
  /** 생일 대신 입력한 만 나이(개월). 이전 생일 기반 입력과 호환됩니다. */
  ageMonths?: number;
  genderOption: GenderOption;
  weightKg: number;
  bodyType: BodyType;
  activityLevel: ActivityLevel;
  foods: FoodInput[];
  snackFrequency: SnackFrequency;
};

export type CalorieStatus =
  | "balanced"
  | "slightly_high"
  | "high"
  | "slightly_low"
  | "low";

export type CalculatorSuccess = {
  ok: true;
  rer: number;
  baseFactor: number;
  bodyFactor: number;
  activityFactor: number;
  recommendedCalories: number;
  foodCalories: number;
  dryFoodCalories: number;
  wetFoodCalories: number;
  snackCalories: number;
  totalCalories: number;
  diffPercent: number;
  status: CalorieStatus;
  /** 계산에 사용된 만 나이(월) */
  ageMonths: number;
};

export type CalculatorError = {
  ok: false;
  error: string;
};

export type CalculatorOutput = CalculatorSuccess | CalculatorError;

// --- 나이 ---

function parseISODate(ymd: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd.trim());
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]) - 1;
  const d = Number(m[3]);
  const dt = new Date(y, mo, d);
  if (
    dt.getFullYear() !== y ||
    dt.getMonth() !== mo ||
    dt.getDate() !== d
  ) {
    return null;
  }
  return dt;
}

export function getBirthDateBounds(ref: Date = new Date()) {
  const toYmd = (year: number, month: number, day: number) =>
    `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const year = ref.getFullYear();
  const month = ref.getMonth();
  const day = ref.getDate();
  const oldestYear = year - 40;
  const oldestDay = Math.min(day, new Date(oldestYear, month + 1, 0).getDate());
  return {
    minBirthDate: toYmd(oldestYear, month, oldestDay),
    maxBirthDate: toYmd(year, month, day),
  };
}

export function validateBirthDate(
  raw: string,
  ref: Date = new Date(),
): { ok: true; ageMonths: number } | CalculatorError {
  const value = raw.trim();
  if (!value) return { ok: false, error: "생년월일을 입력해 주세요." };
  const birth = parseISODate(value);
  if (!birth) return { ok: false, error: "올바른 생년월일을 입력해 주세요." };
  const { minBirthDate, maxBirthDate } = getBirthDateBounds(ref);
  if (value > maxBirthDate) {
    return { ok: false, error: "생년월일은 오늘보다 나중일 수 없어요." };
  }
  if (value < minBirthDate) {
    return { ok: false, error: "최근 40년 이내의 생년월일을 입력해 주세요." };
  }
  let months =
    (ref.getFullYear() - birth.getFullYear()) * 12 +
    (ref.getMonth() - birth.getMonth());
  if (ref.getDate() < birth.getDate()) months -= 1;
  return { ok: true, ageMonths: months };
}

/** 기준일 기준 완료된 개월 수. 유효하지 않은 생년월일은 NaN. */
export function ageInCompletedMonths(birthDate: string, ref: Date = new Date()): number {
  const result = validateBirthDate(birthDate, ref);
  return result.ok ? result.ageMonths : NaN;
}

export function validateAgeMonths(
  ageMonths: number,
): { ok: true; ageMonths: number } | CalculatorError {
  if (!Number.isSafeInteger(ageMonths) || ageMonths < 0 || ageMonths > 480) {
    return { ok: false, error: "개월 수를 0~480 사이의 정수로 입력해 주세요." };
  }
  return { ok: true, ageMonths };
}

// --- 요인 ---

export function rerFromWeightKg(weightKg: number): number {
  return 70 * weightKg ** 0.75;
}

export function baseFactorFor(
  ageMonths: number,
  genderOption: GenderOption,
): number {
  if (ageMonths < 4) return 2.5;
  if (ageMonths < 12) return 2.0;
  if (ageMonths >= 84) return 1.1;
  const neutered =
    genderOption === "male_neutered" || genderOption === "female_neutered";
  return neutered ? 1.2 : 1.4;
}

export function bodyFactorFor(bodyType: BodyType): number {
  switch (bodyType) {
    case "very_thin":
      return 1.15;
    case "thin":
      return 1.1;
    case "normal":
      return 1.0;
    case "overweight":
      return 0.9;
    case "obese":
      return 0.8;
    default: {
      const _exhaustive: never = bodyType;
      return _exhaustive;
    }
  }
}

export function activityFactorFor(level: ActivityLevel): number {
  switch (level) {
    case "low":
      return 0.95;
    case "normal":
      return 1.0;
    case "high":
      return 1.1;
    default: {
      const _exhaustive: never = level;
      return _exhaustive;
    }
  }
}

export function snackPercentOfRecommended(
  freq: SnackFrequency,
): number {
  switch (freq) {
    case "none":
      return 0;
    case "daily":
      return 10;
    case "weekly_2_3":
      return 5;
    case "weekly_less_than_1":
      return 2;
    default: {
      const _exhaustive: never = freq;
      return _exhaustive;
    }
  }
}

export function caloriesForFoodItem(f: FoodInput): number {
  const k = f.kcalPer100g;
  const g = f.amountG;
  const t = f.timesPerDay;
  if (!Number.isFinite(k) || !Number.isFinite(g) || !Number.isFinite(t)) return 0;
  return (k / 100) * g * t;
}

export function foodCaloriesFromFoods(foods: FoodInput[]): number {
  let sum = 0;
  for (const f of foods) {
    sum += caloriesForFoodItem(f);
  }
  return sum;
}

export function foodCaloriesSplitFromFoods(foods: FoodInput[]): {
  dryFoodCalories: number;
  wetFoodCalories: number;
} {
  let dryFoodCalories = 0;
  let wetFoodCalories = 0;
  for (const f of foods) {
    const c = caloriesForFoodItem(f);
    if (f.feedKind === "습식") {
      wetFoodCalories += c;
    } else if (f.feedKind !== "간식") {
      dryFoodCalories += c;
    }
  }
  return { dryFoodCalories, wetFoodCalories };
}

export function statusFromDiffPercent(diffPercent: number): CalorieStatus {
  if (diffPercent >= -5 && diffPercent <= 5) return "balanced";
  if (diffPercent > 5 && diffPercent <= 15) return "slightly_high";
  if (diffPercent > 15) return "high";
  if (diffPercent < -5 && diffPercent >= -15) return "slightly_low";
  return "low";
}

export function calculateCatCalories(
  input: CalculatorInput,
  refDate: Date = new Date(),
): CalculatorOutput {
  const { birthDate, genderOption, weightKg, bodyType, activityLevel, foods } =
    input;

  if (!Number.isFinite(weightKg) || weightKg <= 0) {
    return { ok: false, error: "체중(kg)이 올바르지 않습니다." };
  }

  const age = input.ageMonths === undefined
    ? validateBirthDate(birthDate, refDate)
    : validateAgeMonths(input.ageMonths);
  if (!age.ok) return age;
  const { ageMonths } = age;

  if (foods.length === 0) {
    return { ok: false, error: "급여 사료를 한 가지 이상 추가해 주세요." };
  }
  const mainFoods = foods.filter((food) => food.feedKind !== "간식");
  if (mainFoods.length === 0) {
    return { ok: false, error: "주식 사료를 한 가지 이상 추가해 주세요." };
  }
  if (foods.some(({ kcalPer100g, amountG, timesPerDay }) =>
    !Number.isFinite(kcalPer100g) || kcalPer100g <= 0 ||
    !Number.isFinite(amountG) || amountG <= 0 ||
    !Number.isSafeInteger(timesPerDay) || timesPerDay < 1,
  )) {
    return { ok: false, error: "급여량과 하루 급여 횟수를 확인해 주세요." };
  }

  const rer = rerFromWeightKg(weightKg);
  const baseFactor = baseFactorFor(ageMonths, genderOption);
  const bodyFactor = bodyFactorFor(bodyType);
  const activityFactor = activityFactorFor(activityLevel);

  const recommendedCalories =
    rer * baseFactor * bodyFactor * activityFactor;

  if (!Number.isFinite(recommendedCalories) || recommendedCalories <= 0) {
    return { ok: false, error: "권장 칼로리를 계산할 수 없습니다." };
  }

  const foodCalories = foodCaloriesFromFoods(mainFoods);
  const { dryFoodCalories, wetFoodCalories } =
    foodCaloriesSplitFromFoods(foods);
  const treats = foods.filter((food) => food.feedKind === "간식");
  const snackCalories = treats.length > 0
    ? foodCaloriesFromFoods(treats)
    : recommendedCalories * (snackPercentOfRecommended(input.snackFrequency) / 100);
  const totalCalories = foodCalories + snackCalories;
  const diffPercent =
    ((totalCalories - recommendedCalories) / recommendedCalories) * 100;
  if (!Number.isFinite(totalCalories) || !Number.isFinite(diffPercent)) {
    return { ok: false, error: "입력값이 계산 범위를 벗어났어요. 체중과 급여량을 확인해 주세요." };
  }

  return {
    ok: true,
    rer,
    baseFactor,
    bodyFactor,
    activityFactor,
    recommendedCalories,
    foodCalories,
    dryFoodCalories,
    wetFoodCalories,
    snackCalories,
    totalCalories,
    diffPercent,
    status: statusFromDiffPercent(diffPercent),
    ageMonths,
  };
}

// --- UI(한글) → 계산기 타입 (Step1~3 연동용) ---

function lookupOption<T>(options: Record<string, T>, label: string | null): T | null {
  return typeof label === "string" && Object.prototype.hasOwnProperty.call(options, label)
    ? options[label]
    : null;
}

const GENDER_STEP1_TO_OPTION: Record<string, GenderOption> = {
  남: "male_intact",
  "남(중성화)": "male_neutered",
  여: "female_intact",
  "여(중성화)": "female_neutered",
};

export function genderOptionFromStep1Label(
  label: string | null,
): GenderOption | null {
  return lookupOption(GENDER_STEP1_TO_OPTION, label);
}

const BCS_TO_BODY: Record<string, BodyType> = {
  "매우 마름": "very_thin",
  마름: "thin",
  정상: "normal",
  과체중: "overweight",
  비만: "obese",
};

export function bodyTypeFromStep2Bcs(bcs: string): BodyType | null {
  return lookupOption(BCS_TO_BODY, bcs);
}

const ACTIVITY_TO_LEVEL: Record<string, ActivityLevel> = {
  낮음: "low",
  보통: "normal",
  높음: "high",
};

export function activityLevelFromStep2Label(
  title: string,
): ActivityLevel | null {
  return lookupOption(ACTIVITY_TO_LEVEL, title);
}

const SNACK_LABEL_TO_FREQ: Record<string, SnackFrequency> = {
  "하루 한번": "daily",
  "주2-3회": "weekly_2_3",
  "주 2-3회": "weekly_2_3",
  "주1회 미만": "weekly_less_than_1",
  "주지 않음": "none",
};

export function snackFrequencyFromStep3(
  snack: string | null,
): SnackFrequency | null {
  return lookupOption(SNACK_LABEL_TO_FREQ, snack);
}

/**
 * 숫자를 검증하기 전에 분리해, 이전에 저장된 잘못된 항목도 편집할 수 있게 한다.
 * 제품명에 `/`가 있어도 마지막 두 세그먼트만 급여량과 횟수로 읽는다.
 */
export function splitChipFoodLine(text: string) {
  const m = /^(.+)\/([^/]*)g\/([^/]*)회$/.exec(text.trim());
  const namePart = m?.[1].trim();
  return m && namePart ? { namePart, grams: m[2], times: m[3] } : null;
}

export function parseChipFoodLine(text: string): {
  namePart: string;
  amountG: number;
  timesPerDay: number;
} | null {
  const fields = splitChipFoodLine(text);
  if (!fields) return null;
  const amountG = parseFeedingGrams(fields.grams);
  const timesPerDay = parseFeedingTimes(fields.times);
  if (amountG == null || timesPerDay == null) return null;
  return { namePart: fields.namePart, amountG, timesPerDay };
}

function parsePositiveDecimal(raw: string): number | null {
  const value = raw.trim();
  if (!/^(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(value)) return null;
  const n = Number(value.replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function parseWeightKg(value: string): number | null {
  return parsePositiveDecimal(value);
}

export function parseFeedingGrams(value: string): number | null {
  return parsePositiveDecimal(value);
}

export function parseFeedingTimes(raw: string): number | null {
  const value = raw.trim();
  if (!/^\d+$/.test(value)) return null;
  const n = Number(value);
  return Number.isSafeInteger(n) && n >= 1 ? n : null;
}
