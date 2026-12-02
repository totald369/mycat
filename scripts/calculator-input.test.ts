import assert from "node:assert/strict";
import { test } from "node:test";

import {
  calculateCatCalories,
  getBirthDateBounds,
  parseChipFoodLine,
  parseFeedingGrams,
  parseFeedingTimes,
  parseWeightKg,
  splitChipFoodLine,
  validateBirthDate,
  type CalculatorInput,
} from "@/lib/calculator";
import {
  computeCaloriesWithWizard,
  validateWizardBasics,
  validateWizardBeforeResult,
} from "@/lib/wizardCalories";
import { defaultWizardState, writeWizardState } from "@/lib/wizardStorage";

const ref = new Date(2026, 11, 1);
const base: CalculatorInput = {
  birthDate: "2023-01-01",
  genderOption: "female_neutered",
  weightKg: 4,
  bodyType: "normal",
  activityLevel: "normal",
  snackFrequency: "none",
  foods: [{ kcalPer100g: 400, amountG: 30, timesPerDay: 2, feedKind: "건식" }],
};

test("birth dates must be real calendar dates within the date picker's range", () => {
  assert.deepEqual(getBirthDateBounds(ref), {
    minBirthDate: "1986-12-01",
    maxBirthDate: "2026-12-01",
  });
  for (const birthDate of ["2026-12-02", "1986-11-30", "2025-02-29", "2024-02-30", ""]) {
    assert.equal(validateBirthDate(birthDate, ref).ok, false, birthDate);
    assert.equal(calculateCatCalories({ ...base, birthDate }, ref).ok, false);
  }
  assert.deepEqual(validateBirthDate("2026-12-01", ref), { ok: true, ageMonths: 0 });
  assert.deepEqual(validateBirthDate("1986-12-01", ref), { ok: true, ageMonths: 480 });
  assert.equal(validateBirthDate("2024-02-29", ref).ok, true);
});

test("all Step 1 age methods feed the same age to the calculator", () => {
  const fields = { name: "테스트", gender: "여(중성화)", weight: "4", birthDate: "2023-12-01" };
  const expected = calculateCatCalories({ ...base, birthDate: fields.birthDate }, ref);
  for (const ageMode of ["years", "months", "birthday", undefined] as const) {
    const validation = validateWizardBasics({ ...fields, ageMode, ageYears: "3", ageMonths: "36" }, ref);
    assert.ok(validation.ok);
    assert.deepEqual(calculateCatCalories({ ...base, ...validation.input }, ref), expected);
  }
  for (const ageYears of ["", "0", "-1", "1.5", "41"]) {
    assert.equal(validateWizardBasics({ ...fields, ageMode: "years", ageYears }, ref).ok, false);
  }
  for (const ageMonths of ["", "-1", "1.5", "481"]) {
    assert.equal(validateWizardBasics({ ...fields, ageMode: "months", ageMonths }, ref).ok, false);
  }
  assert.ok(validateWizardBasics({ ...fields, ageMode: "months", ageMonths: "0" }, ref).ok);
});

test("amounts accept full positive decimals and frequency requires a positive integer", () => {
  for (const value of ["", "0", "-1", "4kg", "4.2.3", "4,2.3", "1e2", "Infinity"]) {
    assert.equal(parseWeightKg(value), null, value);
    assert.equal(parseFeedingGrams(value), null, value);
  }
  assert.equal(parseWeightKg(" 4,25 "), 4.25);
  assert.equal(parseFeedingGrams(".5"), 0.5);
  assert.equal(parseFeedingTimes(" 2 "), 2);
  for (const value of ["", "0", "-1", "1.5", "2회", "1e2", "9007199254740992"]) {
    assert.equal(parseFeedingTimes(value), null, value);
  }
  assert.deepEqual(parseChipFoodLine("건식/샘플 A/B/12,5g/2회"), {
    namePart: "건식/샘플 A/B",
    amountG: 12.5,
    timesPerDay: 2,
  });
  const old = "건식/샘플/10.5.6g/0회";
  assert.equal(parseChipFoodLine(old), null);
  assert.deepEqual(splitChipFoodLine(old), {
    namePart: "건식/샘플",
    grams: "10.5.6",
    times: "0",
  });
});

test("the calculator rejects empty or invalid food data and preserves valid totals", () => {
  for (const foods of [
    [],
    [{ ...base.foods[0], amountG: 0 }],
    [{ ...base.foods[0], timesPerDay: 1.5 }],
    [{ ...base.foods[0], kcalPer100g: 0 }],
    [{ ...base.foods[0], amountG: Number.MAX_VALUE }],
  ]) {
    assert.equal(calculateCatCalories({ ...base, foods }, ref).ok, false);
  }
  const valid = calculateCatCalories(base, ref);
  assert.ok(valid.ok);
  assert.equal(valid.totalCalories, 240);
});

test("navigation and result calculation reject the same invalid saved inputs and identify the correction step", () => {
  const entries = new Map<string, string>();
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "window", { configurable: true, value: {} });
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: { getItem: (key: string) => entries.get(key), setItem: (key: string, value: string) => entries.set(key, value) },
  });
  const saved = defaultWizardState();
  Object.assign(saved.step1, { name: "테스트", gender: "여(중성화)", birthDate: base.birthDate, weight: "4" });
  saved.step3.snack = "주지 않음";
  const label = "건식/테스트 사료";
  const chip = { id: "feed", text: `${label}/30g/2회`, tone: "purple" } as const;
  const catalog = [{ id: "feed", apiId: "feed", displayLabel: label, label, kcalPer100g: 400, feedKind: "건식" }];
  const check = (step: 1 | 2 | 3) => {
    writeWizardState(saved);
    const next = validateWizardBeforeResult(undefined, ref);
    const output = computeCaloriesWithWizard(catalog, ref);
    assert.ok(!next.ok && !output.ok);
    assert.equal(next.correctionStep, step);
    assert.equal(output.correctionStep, step);
    assert.equal(next.error, output.error);
  };
  try {
    saved.step3.chips = [chip];
    saved.step1.birthDate = "2026-12-02";
    assert.equal(validateWizardBasics(saved.step1, ref).ok, false);
    check(1);
    saved.step1.birthDate = base.birthDate;
    saved.step1.weight = "4kg";
    check(1);
    saved.step1.weight = "4";
    saved.step2.activity = "constructor";
    check(2);
    saved.step2.activity = "보통";
    saved.step3.chips = [];
    check(3);
    saved.step3.chips = [{ ...chip, text: `${label}/30g/0회` }];
    check(3);
    saved.step3.chips = [chip];
    saved.step3.snack = null;
    writeWizardState(saved);
    assert.equal(validateWizardBeforeResult(undefined, ref).ok, true);
    const valid = computeCaloriesWithWizard(catalog, ref);
    assert.ok(valid.ok);
    assert.equal(valid.totalCalories, 240);
    const treatLabel = "간식/테스트 간식";
    const treatChip = { ...chip, text: `${treatLabel}/35g/2회` };
    const withTreat = [...catalog, {
      id: "treat", apiId: "treat", label: treatLabel, displayLabel: treatLabel,
      feedKind: "간식", kcalPer100g: 50,
    }];
    saved.step3.chips = [chip, treatChip];
    saved.step3.snack = "하루 한번";
    writeWizardState(saved);
    const mixed = computeCaloriesWithWizard(withTreat, ref);
    assert.ok(mixed.ok);
    assert.equal(mixed.foodCalories, 240);
    assert.equal(mixed.snackCalories, 35);
    assert.equal(mixed.totalCalories, 275);
    saved.step3.chips = [treatChip];
    writeWizardState(saved);
    check(3);
    saved.step3.chips = [chip];
    writeWizardState(saved);
    const legacy = computeCaloriesWithWizard(catalog, ref);
    assert.ok(legacy.ok && legacy.snackCalories > 0);
    const unmatched = computeCaloriesWithWizard([], ref);
    assert.ok(!unmatched.ok);
    assert.equal(unmatched.correctionStep, 3);
  } finally {
    for (const [name, descriptor] of [["window", previousWindow], ["localStorage", previousStorage]] as const) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else Reflect.deleteProperty(globalThis, name);
    }
  }
});
