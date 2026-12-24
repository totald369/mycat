import type { CalculatorSuccess } from "@/lib/calculator";
import type { WizardPersistState } from "@/lib/wizardStorage";

export type SavedCat = {
  wizard: WizardPersistState;
  result: CalculatorSuccess;
  savedAt: string;
};
