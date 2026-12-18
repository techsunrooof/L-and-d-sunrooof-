"use client";

import { useCallback, useRef, useState } from "react";
import Link from "next/link";
import {
  IconArrowLeft,
  IconLock,
  IconPlayerPlayFilled,
  IconFileText,
  IconClipboardText,
  IconExternalLink,
  IconDownload,
} from "@tabler/icons-react";
import { cn } from "@/lib/cn";
import { VideoPlayer } from "@/components/video-player";
import { YouTubePlayer } from "@/components/youtube-player";
import { DocumentViewer } from "@/components/document-viewer";
import { AssessmentForm } from "@/components/assessment-form";
import { PolicyLibrary } from "@/components/policy-library";
import { ItemStateLabel } from "@/components/status-chip";
import { recordWatchAction, markVideoWatchedAction, getItemDetailAction } from "@/app/actions";
import type { ClientItemDetail, DaySnapshot, ItemSnapshot, PolicyLibraryVM } from "@/lib/view";
import type { ItemKind } from "@/lib/content";

function KindIcon({ kind, locked }: { kind: ItemKind; locked: boolean }) {
  const cls = locked ? "text-grey" : "text-sun";
  if (kind === "video") return <IconPlayerPlayFilled size={13} className={cls} />;
  if (kind === "document") return <IconFileText size={14} className="text-grey" />;
  return <IconClipboardText size={14} className={cls} />;
}

function fmt(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function videoStateWords(d: Extract<ClientItemDetail, { kind: "video" }>): string {
  if (d.watched) return "Watched to the end";
  if (d.watchedSeconds > 0) return "In progress";
  return "Not started";
}

export function DayModule({
  dayNumber,
  dayTitle,
  initialSnapshot,
  initialSelectedId,
  initialDetail,
  policyLibrary = null,
  initialPolicyView = false,
}: {
  dayNumber: number;
  dayTitle: string;
  initialSnapshot: DaySnapshot;
  initialSelectedId: string | undefined;
  initialDetail: ClientItemDetail | null;
  /** The HR Policy module, when this day has one (Day 1). */
  policyLibrary?: PolicyLibraryVM | null;
  /** Open straight onto the HR Policy category cards. */
  initialPolicyView?: boolean;
}) {
  const [snapshot, setSnapshot] = useState(initialSnapshot);
  const [library, setLibrary] = useState(policyLibrary);
  const policyIds = new Set(library?.categories.flatMap((c) => c.docs.map((d) => d.id)) ?? []);
  // null = the normal player pane; otherwise the HR Policy module is open,
  // on its cards (no docId) or in the reader (docId).
  const [policyMode, setPolicyMode] = useState<{ docId?: string } | null>(
    initialPolicyView
      ? {}
      : initialSelectedId && policyIds.has(initialSelectedId)
        ? { docId: initialSelectedId }
        : null,
  );
  // Opening straight onto the HR Policy cards selects nothing in the playlist,
  // so no other item is wrongly shown as "Open".
  const [selectedId, setSelectedId] = useState(initialPolicyView ? undefined : initialSelectedId);
  const [detail, setDetail] = useState<ClientItemDetail | null>(initialDetail);
  const cache = useRef<Record<string, ClientItemDetail>>(
    initialDetail ? { [initialDetail.id]: initialDetail } : {},
  );
  const selectedRef = useRef(selectedId);
  selectedRef.current = selectedId;

  const allItems: ItemSnapshot[] = snapshot.modules.flatMap((m) => m.items);

  const onProgress = useCallback(async (seconds: number) => {
    const id = selectedRef.current;
    if (!id) return;
    const res = await recordWatchAction({ itemId: id, watchedSeconds: seconds });
    if (res.snapshot) setSnapshot(res.snapshot);
    if (res.watched) {
      setDetail((d) => (d && d.id === id && d.kind === "video" ? { ...d, watched: true } : d));
    }
  }, []);

  const onYouTubeWatched = useCallback(async () => {
    const id = selectedRef.current;
    if (!id) return;
    const res = await markVideoWatchedAction({ itemId: id });
    if (res.snapshot) setSnapshot(res.snapshot);
    setDetail((d) => (d && d.id === id && d.kind === "video" ? { ...d, watched: true } : d));
  }, []);

  const select = useCallback(
    async (id: string) => {
      // "HR policies" points at the HR Policy module: open its cards.
      if (library?.pointerIds.includes(id)) {
        setPolicyMode({});
        setSelectedId(undefined);
        return;
      }
      // A policy document opens in the HR Policy reader, not the plain pane.
      if (policyIds.has(id)) {
        setPolicyMode({ docId: id });
        setSelectedId(id);
        return;
      }
      setPolicyMode(null);
      const row = allItems.find((v) => v.id === id);
      if (!row || !row.unlocked || id === selectedId) return;
      setSelectedId(id);
      const cached = cache.current[id];
      if (cached) {
        setDetail(cached);
      } else {
        const d = await getItemDetailAction(id);
        if (d) {
          cache.current[id] = d;
          setDetail(d);
        }
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [allItems, selectedId, library],
  );

  return (
    <div className="mx-auto max-w-6xl px-6 py-8 md:py-10">
      <Link href="/" className="inline-flex items-center gap-1.5 text-sm text-grey transition hover:text-ink">
        <IconArrowLeft size={16} /> Back to days
      </Link>

      <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="font-[family-name:var(--font-mono)] text-xs text-grey">Day {dayNumber}</div>
          <h1 className="mt-1 font-[family-name:var(--font-sora)] text-2xl font-semibold tracking-tight text-ink md:text-3xl">
            {dayTitle}
          </h1>
        </div>
        {snapshot.gatingTotal > 0 && (
          <div className="flex items-center gap-3">
            <div className="h-1.5 w-40 overflow-hidden rounded-full bg-hairline">
              <div
                className="h-full rounded-full bg-sun transition-[width] duration-500"
                style={{ width: `${(snapshot.gatingDone / snapshot.gatingTotal) * 100}%` }}
              />
            </div>
            <span className="text-sm text-grey">
              {snapshot.gatingDone} of {snapshot.gatingTotal} complete
            </span>
          </div>
        )}
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[1fr_340px]">
        {/* Main area — renders the selected item by kind */}
        <div className="min-w-0">
          {policyMode && library ? (
            <PolicyLibrary
              key={policyMode.docId ?? "cards"}
              library={library}
              initialDocId={policyMode.docId}
              initialDetail={detail && detail.id === policyMode.docId ? detail : null}
              onLibraryChange={setLibrary}
              onOpenDoc={(id) => setSelectedId(id)}
            />
          ) : !detail ? (
            <div className="flex aspect-video items-center justify-center rounded-[11px] border border-hairline text-sm text-grey">
              Select an item to begin.
            </div>
          ) : detail.kind === "video" ? (
            <>
              {detail.youtubeId ? (
                <YouTubePlayer
                  key={detail.id}
                  youtubeId={detail.youtubeId}
                  watched={detail.watched}
                  onWatched={onYouTubeWatched}
                />
              ) : (
                <VideoPlayer detail={detail} onProgress={onProgress} />
              )}
              <div className="mt-4">
                <div className="flex items-center gap-2">
                  <span className="font-[family-name:var(--font-mono)] text-sm text-grey">{detail.number}</span>
                  <h2 className="font-[family-name:var(--font-sora)] text-lg font-semibold text-ink">{detail.title}</h2>
                </div>
                <p className="mt-1 text-sm text-grey">
                  {detail.youtubeId ? "YouTube video" : fmt(detail.durationSeconds)} · {videoStateWords(detail)}
                </p>
                {detail.blurb && <p className="mt-1.5 max-w-prose text-sm text-ink/70">{detail.blurb}</p>}
              </div>
              {detail.companionDoc && (
                <div className="mt-4 flex flex-wrap items-center gap-3 rounded-[11px] border border-hairline px-4 py-3">
                  <IconFileText size={18} className="text-grey" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-ink">{detail.companionDoc.title}</p>
                    <p className="text-xs text-grey">{detail.companionDoc.sizeLabel}</p>
                  </div>
                  <a
                    href={detail.companionDoc.file}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-hairline px-3 py-2 text-sm text-ink transition hover:border-grey/40"
                  >
                    <IconExternalLink size={15} /> Open
                  </a>
                  <a
                    href={detail.companionDoc.file}
                    download
                    className="inline-flex items-center gap-1.5 rounded-lg border border-hairline px-3 py-2 text-sm text-ink transition hover:border-grey/40"
                  >
                    <IconDownload size={15} /> Download
                  </a>
                </div>
              )}
            </>
          ) : detail.kind === "document" ? (
            <DocumentViewer detail={detail} />
          ) : (
            <AssessmentForm
              detail={detail}
              onSubmitted={(snap) => {
                if (snap) setSnapshot(snap);
                setDetail((d) =>
                  d && d.id === detail.id && d.kind === "assessment"
                    ? { ...d, status: "awaiting-review" }
                    : d,
                );
                cache.current[detail.id] = { ...detail, status: "awaiting-review" };
              }}
            />
          )}
        </div>

        {/* Playlist — items grouped under module headings (§5.4) */}
        <aside className="lg:sticky lg:top-6 lg:self-start">
          <h3 className="mb-3 text-sm font-medium text-ink">In this day</h3>
          <div className="flex flex-col gap-4">
            {snapshot.modules.map((m) => (
              <div key={m.id}>
                {library && m.id === library.moduleId ? (
                  <button
                    type="button"
                    onClick={() => {
                      setPolicyMode({});
                      setSelectedId(undefined);
                    }}
                    className="mb-2 flex w-full items-center justify-between px-1 text-left text-xs font-medium text-grey transition hover:text-ink"
                  >
                    <span>{m.title}</span>
                    <span className="font-normal">
                      {library.currentTotal > 0 ? `${library.readTotal} of ${library.currentTotal} read` : "Browse"}
                    </span>
                  </button>
                ) : (
                  <div className="mb-2 px-1 text-xs font-medium text-grey">{m.title}</div>
                )}
                <ol className="flex flex-col gap-2">
                  {m.items.map((v) => {
                    const playing = v.id === selectedId;
                    const locked = v.status === "locked";
                    return (
                      <li key={v.id}>
                        <button
                          type="button"
                          disabled={locked}
                          onClick={() => select(v.id)}
                          aria-current={playing ? "true" : undefined}
                          className={cn(
                            "relative flex w-full items-center gap-3 overflow-hidden rounded-lg border p-2.5 text-left transition",
                            playing ? "border-hairline bg-warm/40" : "border-hairline",
                            locked ? "cursor-not-allowed" : "hover:border-grey/40",
                          )}
                        >
                          {playing && <span className="absolute inset-y-0 left-0 w-1 bg-sun" />}
                          {v.kind === "video" ? (
                            <div className={cn("relative h-10 w-[64px] shrink-0 overflow-hidden rounded bg-stage", locked && "media-locked")}>
                              {v.thumbnail && (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={v.thumbnail} alt="" className="h-full w-full object-cover" />
                              )}
                              <span className="absolute inset-0 grid place-items-center">
                                {locked ? (
                                  <IconLock size={13} className="text-grey" />
                                ) : (
                                  <IconPlayerPlayFilled size={14} className="text-white/90 drop-shadow" />
                                )}
                              </span>
                            </div>
                          ) : (
                            <div className="grid h-10 w-[64px] shrink-0 place-items-center rounded border border-hairline bg-paper">
                              {locked ? <IconLock size={13} className="text-grey" /> : <KindIcon kind={v.kind} locked={locked} />}
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="font-[family-name:var(--font-mono)] text-xs text-grey">{v.number}</span>
                              <span className={cn("truncate text-sm", locked ? "text-grey" : "text-ink")}>{v.title}</span>
                            </div>
                            <ItemStateLabel kind={v.kind} status={v.status} playing={playing} className="mt-0.5" />
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </div>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
}
