"use client";

type HubListSearchProps = {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  label?: string;
  resultCount?: number;
  totalCount?: number;
};

/** 공지·문서·메시지 목록용 공통 검색창 */
export function HubListSearch({
  value,
  onChange,
  placeholder = "제목·내용 검색",
  label = "목록 검색",
  resultCount,
  totalCount,
}: HubListSearchProps) {
  const showCount =
    typeof resultCount === "number" &&
    typeof totalCount === "number" &&
    value.trim().length > 0;

  return (
    <div className="space-y-1.5">
      <label className="sr-only" htmlFor="hub-list-search">
        {label}
      </label>
      <input
        id="hub-list-search"
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete="off"
        className="w-full max-w-md rounded-md border border-line bg-bg-elevated px-3 py-2 text-sm text-fg outline-none placeholder:text-fg-muted focus:border-accent"
      />
      {showCount ? (
        <p className="text-xs text-fg-muted">
          {resultCount} / {totalCount}건
        </p>
      ) : null}
    </div>
  );
}

export function matchesHubSearch(
  query: string,
  ...parts: Array<string | null | undefined>
): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return parts.some((p) => (p ?? "").toLowerCase().includes(q));
}
