import { NextResponse } from "next/server";
import { bundledBreeds, formatApiBreed, formatBreed } from "@/lib/breedCatalog";
import { prisma } from "@/lib/prisma";

type CatApiBreedRow = { id: string; name: string };

async function breedsFromCatApi(key: string) {
  const res = await fetch("https://api.thecatapi.com/v1/breeds", {
    headers: { "x-api-key": key },
    signal: AbortSignal.timeout(3000),
    next: { revalidate: 86_400 },
  });

  if (!res.ok) {
    throw new Error(
      `The Cat API 품종 목록을 가져오지 못했습니다. (${res.status})`,
    );
  }

  const breeds = (await res.json()) as CatApiBreedRow[];
  if (
    !Array.isArray(breeds) ||
    breeds.length === 0 ||
    breeds.some((b) =>
      typeof b?.id !== "string" ||
      !b.id.trim() ||
      typeof b.name !== "string" ||
      !b.name.trim()
    )
  ) {
    throw new Error("The Cat API 품종 데이터가 비어 있거나 올바르지 않습니다.");
  }

  return breeds
    .sort((a, b) => a.name.localeCompare(b.name, "en"))
    .map((b) => formatApiBreed(b.id, b.name));
}

async function breedsFromDb() {
  const rows = await prisma.breed.findMany({
    orderBy: { nameEn: "asc" },
    select: {
      id: true,
      apiId: true,
      nameEn: true,
      nameKo: true,
    },
  });
  return rows.map((r) => formatBreed(r.id, r.apiId, r.nameEn, r.nameKo));
}

export async function GET() {
  if (process.env.DATABASE_URL) {
    try {
      const items = await breedsFromDb();
      if (items.length > 0) {
        return NextResponse.json({ items });
      }
    } catch (e) {
      console.warn("[api/breeds] DB 품종 로드 실패:", e);
    }
  }

  const key = process.env.CAT_API_KEY?.trim();
  if (key) {
    try {
      const items = await breedsFromCatApi(key);
      return NextResponse.json({ items });
    } catch (e) {
      console.warn("[api/breeds] The Cat API 품종 로드 실패, 내장 목록 사용:", e);
    }
  }
  return NextResponse.json({ items: bundledBreeds });
}
