"use client";

import type { ReactNode } from "react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { PawWoodLink } from "@/components/design/PawButton";
import {
  wizardModalOverlayClass,
  wizardModalPanelClass,
} from "@/components/design/wizardLayoutClasses";
import { IconClose, IconSearch } from "@/components/wireframe/icons";
import { filterCatalogByQuery } from "@/lib/feedSearchUtils";

export type CatalogItem = {
  id: string;
  slug?: string;
  label: string;
  feedKind?: string;
  kcalPer100g?: number | null;
  servingGrams?: number | null;
  nameEn?: string | null;
  nameKo?: string | null;
  displayLabel?: string | null;
  brand?: string | null;
  name?: string | null;
  category?: string | null;
  feedCondition?: string | null;
  lifeStage?: string | null;
  rawType?: string | null;
  /** CSV ingredients — 검색·유사 추천용 */
  ingredients?: string | null;
  /** 선택 필드 — 데이터에 있을 때만 검색 */
  features?: string | null;
  nutritionAnalysis?: string | null;
};

type Props = {
  open: boolean;
  initialQuery: string;
  onClose: () => void;
  onSelect: (item: CatalogItem) => void;
  title: string;
  titleId: string;
  placeholder: string;
  fetchUrl: string;
  emptyDbHint: ReactNode;
  loadErrorMessage: string;
  feedRequestHref?: string;
  fallbackItems?: CatalogItem[];
};

export function CatalogSearchModal({
  open,
  initialQuery,
  onClose,
  onSelect,
  title,
  titleId,
  placeholder,
  fetchUrl,
  emptyDbHint,
  loadErrorMessage,
  feedRequestHref,
  fallbackItems,
}: Props) {
  const [draft, setDraft] = useState("");
  const [searched, setSearched] = useState(false);
  const [activeQuery, setActiveQuery] = useState("");
  const [catalog, setCatalog] = useState<CatalogItem[]>(fallbackItems ?? []);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setDraft(initialQuery);
    const q = initialQuery.trim();
    if (q) {
      setSearched(true);
      setActiveQuery(q);
    } else {
      setSearched(false);
      setActiveQuery("");
    }
  }, [open, initialQuery]);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    if (fallbackItems) setCatalog(fallbackItems);
    setLoading(!fallbackItems);
    setLoadError(null);
    fetch(fetchUrl, { signal: controller.signal })
      .then(async (res) => {
        const data = (await res.json()) as {
          items?: CatalogItem[];
          error?: string;
        };
        if (!res.ok) {
          throw new Error(data.error ?? loadErrorMessage);
        }
        if (!controller.signal.aborted) {
          const items = Array.isArray(data.items) ? data.items : [];
          setCatalog(items.length ? items : fallbackItems ?? []);
        }
      })
      .catch((e: Error) => {
        if (!controller.signal.aborted && !fallbackItems) {
          setCatalog([]);
          setLoadError(e.message);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [open, fetchUrl, loadErrorMessage, fallbackItems]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  const runSearch = useCallback(() => {
    setSearched(true);
    setActiveQuery(draft.trim());
  }, [draft]);

  const results = useMemo(() => {
    if (!searched) return [];
    return filterCatalogByQuery(catalog, activeQuery);
  }, [searched, activeQuery, catalog]);

  if (!open) return null;

  return (
    <div className={wizardModalOverlayClass}>
      <div
        className={`${wizardModalPanelClass} bg-[#fffcf9]`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
      <header className="relative flex shrink-0 items-center justify-center border-b border-[#dedee0] px-4 pb-3.5 pt-[max(0.875rem,env(safe-area-inset-top))]">
        <button
          type="button"
          aria-label="닫기"
          className="absolute left-4 top-1/2 -translate-y-1/2 text-[#555]"
          onClick={onClose}
        >
          <IconClose />
        </button>
        <h2 id={titleId} className="text-lg font-normal text-[#111]">
          {title}
        </h2>
      </header>

      <div className="shrink-0 px-4 pt-4">
        <div className="relative">
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                runSearch();
              }
            }}
            placeholder={placeholder}
            className="w-full rounded-xl border-0 bg-[#f5f1ed] py-3.5 pl-4 pr-11 text-base text-[#111] placeholder:text-[#afb4a6] focus:outline-none focus:ring-2 focus:ring-[#f8620c]/35"
          />
          <button
            type="button"
            aria-label="검색"
            className="absolute right-4 top-1/2 -translate-y-1/2 text-[#555]"
            onClick={runSearch}
          >
            <IconSearch className="size-6" />
          </button>
        </div>
        {feedRequestHref ? (
          <div className="mt-3 shrink-0">
            <PawWoodLink
              href={feedRequestHref}
              pawHalf="none"
              prefetch={false}
              target="_blank"
              rel="noopener noreferrer"
              className="text-center"
              aria-label="사료 추가 요청 (새 탭에서 열기)"
            >
              사료 추가 요청
            </PawWoodLink>
          </div>
        ) : null}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-4">
        {loadError ? (
          <p className="text-sm text-red-600" role="alert">
            {loadError}
          </p>
        ) : null}
        {loading ? (
          <p className="text-sm text-neutral-500">불러오는 중…</p>
        ) : null}
        {!loading && !loadError && catalog.length === 0 ? (
          <p className="mt-2 text-sm text-neutral-500">{emptyDbHint}</p>
        ) : null}
        {searched && !loading ? (
          <>
            <p className="text-sm font-semibold text-[#111]">
              검색결과 ({results.length})
            </p>
            <ul className="mt-3 divide-y divide-[#dedee0] border-t border-[#dedee0]">
              {results.map((row) => (
                <li key={row.id}>
                  <button
                    type="button"
                    className="w-full py-3.5 text-left text-sm font-normal text-[#111] active:bg-[#f5f1ed]"
                    onClick={() => {
                      onSelect(row);
                      onClose();
                    }}
                  >
                    {row.label}
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </div>
    </div>
    </div>
  );
}
