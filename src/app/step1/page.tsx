"use client";

import { useRouter } from "next/navigation";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { FieldLabel } from "@/components/design/FieldLabel";
import { PawPrimaryButton } from "@/components/design/PawButton";
import { WizardBottomBar } from "@/components/design/WizardBottomBar";
import { WizardHeader } from "@/components/design/WizardHeader";
import { WizardSelectedChoiceLayers } from "@/components/design/WizardSelectedChoiceLayers";
import { WizardProgress } from "@/components/design/WizardProgress";
import { ValidationToast } from "@/components/design/ValidationToast";
import {
  wizardFormCardClass,
  wizardFormInnerClass,
  wizardContentWidthClass,
  wizardPageColumnClass,
  wizardShellClass,
} from "@/components/design/wizardLayoutClasses";
import {
  wizardChoiceClass,
  wizardChoiceSelectedClass,
  wizardInputClass,
  wizardInputInRowClass,
  wizardInputRowClass,
} from "@/components/design/wizardFieldClasses";
import { BreedSearchModal } from "@/components/wireframe/BreedSearchModal";
import { IconSearch } from "@/components/wireframe/icons";
import { DISPLAY_BUTTON, DISPLAY_TITLE } from "@/constants/displayTextSvg";
import { getBirthDateBounds } from "@/lib/calculator";
import { validateWizardBasics } from "@/lib/wizardCalories";
import { patchWizardState, readWizardState, type AgeInputMode } from "@/lib/wizardStorage";

const GENDER_OPTIONS = [
  "남",
  "남(중성화)",
  "여",
  "여(중성화)",
] as const;

const AGE_MODES = {
  years: { label: "나이로", hint: "대략적인 만 나이를 입력해 주세요." },
  months: { label: "개월 수로", hint: "1살 미만은 개월 수로 입력해 주세요." },
  birthday: { label: "태어난 날로", hint: "태어난 날짜를 입력해 주세요." },
} as const;

function formatBirthDisplay(iso: string): string {
  if (!iso) return "";
  const [y, m, d] = iso.split("-");
  if (!y || !m || !d) return iso;
  return `${y}.${m}.${d}`;
}

export default function Step1Page() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [ageMode, setAgeMode] = useState<AgeInputMode>("years");
  const [ageYears, setAgeYears] = useState("");
  const [ageMonths, setAgeMonths] = useState("");
  const [weightUnknown, setWeightUnknown] = useState(false);
  const [gender, setGender] = useState<string | null>(null);
  const [weight, setWeight] = useState("");
  const [breed, setBreed] = useState("");
  const [breedModalOpen, setBreedModalOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const weightInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const s = readWizardState().step1;
    setName(s.name);
    setBirthDate(s.birthDate);
    setAgeMode(s.ageMode ?? (s.birthDate ? "birthday" : "years"));
    setAgeYears(s.ageYears ?? "");
    setAgeMonths(s.ageMonths ?? "");
    setGender(s.gender);
    setWeight(s.weight);
    setBreed(s.breed);
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    patchWizardState({
      step1: {
        name,
        birthDate,
        ageMode,
        ageYears,
        ageMonths,
        gender,
        weight,
        breed,
      },
    });
  }, [
    hydrated,
    name,
    birthDate,
    ageMode,
    ageYears,
    ageMonths,
    gender,
    weight,
    breed,
  ]);

  useEffect(() => {
    if (!error) return;
    const timer = setTimeout(() => setError(null), 2200);
    return () => clearTimeout(timer);
  }, [error]);

  const { maxBirthDate, minBirthDate } = getBirthDateBounds();

  const goNext = () => {
    const step1 = { name, birthDate, ageMode, ageYears, ageMonths, gender, weight, breed };
    const validation = validateWizardBasics({ ...step1, weight: weightUnknown ? "" : weight });
    if (!validation.ok) {
      setError(validation.error);
      return;
    }
    setError(null);
    patchWizardState({ step1 });
    router.push("/step2");
  };

  return (
    <>
      {error ? <ValidationToast message={error} /> : null}
      <div className={wizardShellClass}>
        <div className={wizardPageColumnClass}>
          <WizardHeader />
          <div className={wizardContentWidthClass}>
            <WizardProgress step={1} />
            <div>
              <h1>
                <Image
                  src={DISPLAY_TITLE.step1.src}
                  alt={DISPLAY_TITLE.step1.alt}
                  width={DISPLAY_TITLE.step1.width}
                  height={DISPLAY_TITLE.step1.height}
                  className="h-auto w-auto object-contain"
                  unoptimized
                  sizes="200px"
                />
              </h1>
              <p className="mt-2 text-base leading-[1.4] text-[#555]">
                우리 아이를 위한 최적의 영양 설계를 위해 기본정보를 입력해 주세요.
              </p>
            </div>
          </div>

          <div className={`${wizardFormCardClass} wf-step1-form`}>
            <div className={wizardFormInnerClass}>
              <div>
                <FieldLabel required>이름</FieldLabel>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="예: 페퍼"
                  className={wizardInputClass}
                />
              </div>

              <fieldset className="flex min-w-0 flex-col gap-2">
                <legend className="mb-2 text-sm font-medium leading-5 text-[#111]">나이</legend>
                <p className="text-xs leading-[18px] text-[#555]">정확한 생일을 몰라도 괜찮아요.</p>
                <div className="grid grid-cols-3" role="group" aria-label="나이 입력 방식">
                  {(Object.keys(AGE_MODES) as AgeInputMode[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      aria-pressed={ageMode === mode}
                      onClick={() => {
                        setAgeMode(mode);
                        setError(null);
                      }}
                      className={`h-11 rounded-lg border border-[#d9d9d9] px-1 text-sm font-medium whitespace-nowrap ${
                        ageMode === mode ? "bg-[#6f4425] text-white" : "bg-white text-[#111]"
                      }`}
                    >
                      {AGE_MODES[mode].label}
                    </button>
                  ))}
                </div>
                {ageMode === "birthday" ? (
                  <div className="group relative">
                    <input
                      id="birth-date"
                      type="date"
                      value={birthDate}
                      min={minBirthDate}
                      max={maxBirthDate}
                      onChange={(e) => setBirthDate(e.target.value)}
                      aria-label="생년월일 선택"
                      aria-describedby="step1-age-hint"
                      className={`${wizardInputClass} wf-birth-date-field block h-14 w-full py-0`}
                    />
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute inset-y-0 left-4 flex items-center text-base group-focus-within:invisible ${
                        birthDate ? "text-[#111]" : "text-[#afb4a6]"
                      }`}
                    >
                      {birthDate ? formatBirthDisplay(birthDate) : "YYYY.MM.DD"}
                    </span>
                  </div>
                ) : (
                  <div className="flex h-14 items-center gap-2 rounded-xl bg-[#f5f1ed] px-4 focus-within:ring-2 focus-within:ring-[#f8620c]/35">
                    <input
                      key={ageMode}
                      type="text"
                      inputMode="numeric"
                      value={ageMode === "years" ? ageYears : ageMonths}
                      onChange={(e) => (ageMode === "years" ? setAgeYears : setAgeMonths)(e.target.value)}
                      aria-label={ageMode === "years" ? "만 나이" : "개월 수"}
                      aria-describedby="step1-age-hint"
                      placeholder={ageMode === "years" ? "예: 3" : "예: 7"}
                      className={wizardInputInRowClass}
                    />
                    <span aria-hidden="true" className="text-sm text-[#111]">
                      {ageMode === "years" ? "살" : "개월"}
                    </span>
                  </div>
                )}
                <p id="step1-age-hint" className="text-xs leading-[18px] text-[#555]">
                  {AGE_MODES[ageMode].hint}
                </p>
              </fieldset>

              <div>
                <FieldLabel required>성별 및 중성화 여부</FieldLabel>
                <div className="grid grid-cols-2 gap-1">
                  {GENDER_OPTIONS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      aria-pressed={gender === opt}
                      onClick={() => {
                        setGender(opt);
                        requestAnimationFrame(() => {
                          weightInputRef.current?.focus();
                          weightInputRef.current?.scrollIntoView({
                            behavior: "smooth",
                            block: "center",
                          });
                        });
                      }}
                      className={`touch-manipulation ${
                        gender === opt
                          ? wizardChoiceSelectedClass
                          : wizardChoiceClass
                      }`}
                    >
                      {gender === opt ? <WizardSelectedChoiceLayers /> : null}
                      <span className="relative z-10">{opt}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <FieldLabel required>현재 체중</FieldLabel>
                <div className="flex items-center gap-4">
                  <div className="flex h-14 min-w-0 flex-1 items-center gap-2 rounded-xl bg-[#f5f1ed] px-4 focus-within:ring-2 focus-within:ring-[#f8620c]/35">
                    <input
                      ref={weightInputRef}
                      type="text"
                      value={weight}
                      onChange={(e) => {
                        setWeight(e.target.value);
                        setWeightUnknown(false);
                      }}
                      placeholder="0.0"
                      aria-label="현재 체중"
                      aria-describedby={weightUnknown ? "step1-weight-hint" : undefined}
                      inputMode="decimal"
                      className={wizardInputInRowClass}
                    />
                    <span className="shrink-0 text-base font-bold text-[#111]">Kg</span>
                  </div>
                  <label className="flex shrink-0 items-center gap-2 whitespace-nowrap text-sm text-[#111]">
                    <input
                      type="checkbox"
                      checked={weightUnknown}
                      onChange={(e) => setWeightUnknown(e.target.checked)}
                      className="wf-step1-weight-check size-5 shrink-0 appearance-none rounded border border-[#dedee0] bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6f4425]"
                    />
                    정확히 모름
                  </label>
                </div>
                {weightUnknown ? (
                  <p id="step1-weight-hint" className="mt-2 text-xs leading-[18px] text-[#555]">
                    급여량을 계산하려면 체중이 필요해요. 고양이를 안고 잰 체중에서 보호자 체중을 빼 보세요.
                  </p>
                ) : null}
              </div>

              <div className="min-w-0">
                <FieldLabel>품종</FieldLabel>
                <div className={wizardInputRowClass}>
                  <input
                    type="text"
                    value={breed}
                    onChange={(e) => setBreed(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key !== "Enter") return;
                      e.preventDefault();
                      setBreedModalOpen(true);
                    }}
                    placeholder="예: 샴, 브리티시 숏헤어..."
                    className={wizardInputInRowClass}
                  />
                  <button
                    type="button"
                    aria-label="품종 검색"
                    className="shrink-0 text-[#555]"
                    onClick={() => setBreedModalOpen(true)}
                  >
                    <IconSearch className="size-6" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <WizardBottomBar>
        <PawPrimaryButton onClick={goNext} labelSvg={DISPLAY_BUTTON.step1Next}>
          다음 ♧
        </PawPrimaryButton>
      </WizardBottomBar>

      <BreedSearchModal
        open={breedModalOpen}
        initialQuery={breed}
        onClose={() => setBreedModalOpen(false)}
        onSelect={setBreed}
      />
    </>
  );
}
