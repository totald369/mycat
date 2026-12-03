import nameKoByApiId from "../../prisma/breedKoByApiId.json";
import nameEnByApiId from "@/data/breedEnByApiId.json";

const koreanNames: Readonly<Record<string, string | undefined>> = nameKoByApiId;

export function formatBreed(
  id: string,
  apiId: string,
  nameEn: string,
  nameKo: string | null,
) {
  return {
    id,
    apiId,
    nameEn,
    nameKo,
    label: nameKo ? `${nameKo} (${nameEn})` : nameEn,
  };
}

export function formatApiBreed(apiId: string, nameEn: string) {
  return formatBreed(apiId, apiId, nameEn, koreanNames[apiId] ?? null);
}

// English names are a snapshot of the seeded Breed table, keyed by The Cat API ID.
export const bundledBreeds = Object.entries(nameEnByApiId)
  .sort(([, a], [, b]) => a.localeCompare(b, "en"))
  .map(([id, name]) => formatApiBreed(id, name));
