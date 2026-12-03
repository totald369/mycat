"use client";

import { CatalogSearchModal } from "@/components/wireframe/CatalogSearchModal";
import { bundledBreeds } from "@/lib/breedCatalog";

type Props = {
  open: boolean;
  initialQuery: string;
  onClose: () => void;
  onSelect: (label: string) => void;
};

export function BreedSearchModal(props: Props) {
  return (
    <CatalogSearchModal
      {...props}
      onSelect={(item) => props.onSelect(item.label)}
      title="품종"
      titleId="breed-modal-title"
      placeholder="샴, 브리티시 숏헤어..."
      fetchUrl="/api/breeds"
      fallbackItems={bundledBreeds}
      loadErrorMessage="품종 목록을 불러오지 못했습니다."
      emptyDbHint="표시할 품종이 없습니다."
    />
  );
}
