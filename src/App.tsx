import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bell,
  ChevronLeft,
  ChevronRight,
  Clipboard,
  Copy,
  Home,
  ImagePlus,
  Layers3,
  Menu,
  Moon,
  Plus,
  Search,
  Sparkles,
  Sun,
  Trash2,
  UserRound,
  X
} from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { clamp, cn } from "@/lib/utils";

type DayKey = "mon" | "tue" | "wed" | "thu" | "fri" | "weekend";

type MoodImage = {
  id: string;
  src: string;
  name: string;
  debug?: string;
  terms: string[];
  status: "analyzing" | "ready" | "error";
  createdAt: string;
};

type WeekBoard = {
  images: Record<DayKey, MoodImage[]>;
  notes: string;
  noteHeight: number;
};

type DayCell = {
  key: DayKey;
  label: string;
  title: string;
  gradient: string;
  accent: string;
};

const dayCells: DayCell[] = [
  { key: "mon", label: "周一", title: "Mood Capture", gradient: "from-[#fff2c8] via-[#ffc989] to-[#ef8ca9]", accent: "bg-[#ffd36a]" },
  { key: "tue", label: "周二", title: "Golden Ratio", gradient: "from-[#ffd694] via-[#ffa474] to-[#d96e91]", accent: "bg-[#ffbd55]" },
  { key: "wed", label: "周三", title: "Negative Space", gradient: "from-[#7c5ccd] via-[#6651b8] to-[#433275]", accent: "bg-[#ffaf64]" },
  { key: "thu", label: "周四", title: "Visual Center", gradient: "from-[#ffad8a] via-[#ff696f] to-[#ee4f7b]", accent: "bg-[#ffd36a]" },
  { key: "fri", label: "周五", title: "Texture Layer", gradient: "from-[#31e9c7] via-[#159eb1] to-[#3472b7]", accent: "bg-[#ffbf5d]" },
  { key: "weekend", label: "周末", title: "Brand Color", gradient: "from-[#ffd7a1] via-[#ffa76d] to-[#f58a77]", accent: "bg-[#ffae54]" }
];

const fallbackTerms = [
  "负空间",
  "黄金分割",
  "色彩和谐",
  "字体对比",
  "纹理叠加",
  "品牌色",
  "留白呼吸",
  "视觉重心",
  "渐进层次",
  "无衬线体"
];

const STORAGE_KEY = "ai-moodboard-weekly-journal";

function emptyWeek(): WeekBoard {
  return {
    images: { mon: [], tue: [], wed: [], thu: [], fri: [], weekend: [] },
    notes: "",
    noteHeight: 180
  };
}

function startOfIsoWeek(date: Date) {
  const next = new Date(date);
  next.setHours(0, 0, 0, 0);
  const day = next.getDay() || 7;
  next.setDate(next.getDate() - day + 1);
  return next;
}

function addDays(date: Date, days: number) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function weekKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

function formatDate(date: Date) {
  return `${date.getMonth() + 1}.${date.getDate()}`;
}

function isoWeekNumber(date: Date) {
  const target = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
  return Math.ceil(((target.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

function fileToDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

async function fileToPreviewDataUrl(file: File) {
  try {
    const bitmap = await createImageBitmap(file);
    const preview = bitmapToDataUrl(bitmap);
    bitmap.close();
    return preview;
  } catch {
    const objectUrl = URL.createObjectURL(file);

    try {
      return await imageUrlToDataUrl(objectUrl);
    } catch {
      return fileToDataUrl(file);
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }
}

function bitmapToDataUrl(bitmap: ImageBitmap) {
  const maxSize = 1280;
  const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");

  if (!context) {
    throw new Error("Canvas is not available.");
  }

  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.88);
}

function imageUrlToDataUrl(url: string) {
  return new Promise<string>((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const maxSize = 1280;
      const scale = Math.min(1, maxSize / Math.max(image.width, image.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const context = canvas.getContext("2d");

      if (!context) {
        reject(new Error("Canvas is not available."));
        return;
      }

      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL("image/jpeg", 0.88));
    };
    image.onerror = reject;
    image.src = url;
  });
}

function getClipboardImageFiles(data: DataTransfer | null) {
  if (!data) return [];

  const files = [...data.files].filter((file) => file.type.startsWith("image/"));
  if (files.length) return files;

  return [...data.items]
    .filter((item) => item.kind === "file" && item.type.startsWith("image/"))
    .map((item) => item.getAsFile())
    .filter((file): file is File => Boolean(file));
}

async function analyzeImage(src: string) {
  const response = await fetch("/api/analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ image: src })
  });

  if (!response.ok) throw new Error("Analyze request failed");
  const data = (await response.json()) as { terms?: string[] };
  return data.terms?.length ? data.terms.slice(0, 10) : fallbackTerms;
}

export default function App() {
  const [anchorWeek, setAnchorWeek] = useState(() => startOfIsoWeek(new Date()));
  const [boards, setBoards] = useState<Record<string, WeekBoard>>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });
  const [selectedDay, setSelectedDay] = useState<DayKey>("mon");
  const [dark, setDark] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const dragStart = useRef<{ y: number; height: number } | null>(null);

  const currentKey = weekKey(anchorWeek);
  const board = boards[currentKey] ?? emptyWeek();
  const weekEnd = addDays(anchorWeek, 6);

  const dates = useMemo(
    () => ({
      mon: anchorWeek,
      tue: addDays(anchorWeek, 1),
      wed: addDays(anchorWeek, 2),
      thu: addDays(anchorWeek, 3),
      fri: addDays(anchorWeek, 4),
      weekend: addDays(anchorWeek, 5)
    }),
    [anchorWeek]
  );

  const allTerms = useMemo(() => {
    const terms = Object.values(board.images).flat().flatMap((image) => image.terms);
    return terms.length ? [...new Set(terms)].slice(0, 10) : fallbackTerms;
  }, [board.images]);

  const totalImages = Object.values(board.images).flat().length;

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(boards));
    } catch (error) {
      console.warn("Weekly board is too large to persist in localStorage.", error);
    }
  }, [boards]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);

  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const files = getClipboardImageFiles(event.clipboardData);
      if (files.length) {
        event.preventDefault();
        void addFiles(files, selectedDay);
      }
    };

    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [selectedDay, currentKey]);

  function patchBoard(updater: (week: WeekBoard) => WeekBoard) {
    setBoards((previous) => {
      const base = previous[currentKey] ?? emptyWeek();
      return { ...previous, [currentKey]: updater(base) };
    });
  }

  async function addFiles(files: File[], day: DayKey) {
    const imageFiles = files.filter((file) => file.type.startsWith("image/"));
    for (const file of imageFiles) {
      const instantPreview = URL.createObjectURL(file);
      const id = crypto.randomUUID();
      const pending: MoodImage = {
        id,
        src: instantPreview,
        name: file.name,
        debug: `${file.type || "image"} · ${Math.max(1, Math.round(file.size / 1024))}KB · blob`,
        terms: [],
        status: "analyzing",
        createdAt: new Date().toISOString()
      };

      patchBoard((week) => ({
        ...week,
        images: { ...week.images, [day]: [pending, ...week.images[day]] }
      }));

      try {
        const analysisSrc = await fileToDataUrl(file);
        const terms = await analyzeImage(analysisSrc);
        updateImage(id, { terms, status: "ready" });
      } catch {
        updateImage(id, { terms: fallbackTerms, status: "error" });
      }
    }
  }

  function updateImage(id: string, patch: Partial<MoodImage>) {
    patchBoard((week) => {
      const images = { ...week.images };
      for (const day of Object.keys(images) as DayKey[]) {
        images[day] = images[day].map((image) =>
          image.id === id ? { ...image, ...patch } : image
        );
      }
      return { ...week, images };
    });
  }

  function deleteImage(id: string) {
    patchBoard((week) => {
      const images = { ...week.images };
      for (const day of Object.keys(images) as DayKey[]) {
        images[day] = images[day].filter((image) => image.id !== id);
      }
      return { ...week, images };
    });
  }

  function deleteTerm(imageId: string, term: string) {
    patchBoard((week) => {
      const images = { ...week.images };
      for (const day of Object.keys(images) as DayKey[]) {
        images[day] = images[day].map((image) =>
          image.id === imageId
            ? { ...image, terms: image.terms.filter((item) => item !== term) }
            : image
        );
      }
      return { ...week, images };
    });
  }

  async function copyTerm(term: string) {
    await navigator.clipboard.writeText(term);
    setCopied(term);
    window.setTimeout(() => setCopied(null), 1100);
  }

  function handlePointerMove(event: PointerEvent) {
    if (!dragStart.current) return;
    const delta = event.clientY - dragStart.current.y;
    patchBoard((week) => ({
      ...week,
      noteHeight: clamp(dragStart.current!.height + delta, 130, 360)
    }));
  }

  function handlePointerUp() {
    dragStart.current = null;
    window.removeEventListener("pointermove", handlePointerMove);
    window.removeEventListener("pointerup", handlePointerUp);
  }

  function beginResize(event: React.PointerEvent<HTMLDivElement>) {
    dragStart.current = { y: event.clientY, height: board.noteHeight };
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
  }

  return (
    <main className="min-h-screen overflow-hidden bg-[#24174d] text-white">
      <div className="fixed inset-0 bg-[radial-gradient(circle_at_12%_0%,rgba(255,211,123,.95),transparent_24rem),radial-gradient(circle_at_93%_18%,rgba(255,124,110,.64),transparent_22rem),radial-gradient(circle_at_12%_92%,rgba(255,255,255,.45),transparent_12rem),linear-gradient(145deg,#ff796e_0%,#6245b7_45%,#101d51_100%)]" />
      <div className="fixed -left-28 top-10 h-[520px] w-[520px] rounded-full border border-white/20" />
      <div className="fixed -right-24 bottom-8 h-[420px] w-[420px] rounded-full bg-[#18235f]/60 blur-2xl" />

      <div className="relative mx-auto flex min-h-screen max-w-7xl gap-5 px-5 py-5 lg:px-7">
        <Sidebar selectedDay={selectedDay} onSelectDay={setSelectedDay} />

        <section className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-[30px] border border-white/24 bg-white/12 shadow-[0_30px_90px_rgba(17,14,55,.36)] backdrop-blur-xl">
          <header className="relative overflow-hidden px-5 py-5 sm:px-7">
            <div className="absolute inset-0 bg-[linear-gradient(120deg,rgba(255,214,128,.92),rgba(255,134,118,.58),rgba(97,72,184,.1))]" />
            <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-center gap-4">
                <button className="grid h-11 w-11 place-items-center rounded-full bg-white/15 text-white/82 backdrop-blur transition hover:bg-white/24" aria-label="菜单">
                  <Menu className="h-5 w-5" />
                </button>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[.26em] text-white/76">AI Moodboard</p>
                  <h1 className="mt-1 font-journal text-3xl text-white">情绪板术语工作台</h1>
                  <p className="mt-1 text-sm text-white/74">
                    第 {isoWeekNumber(anchorWeek)} 周 · {formatDate(anchorWeek)} - {formatDate(weekEnd)}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  className="grid h-10 w-10 place-items-center rounded-full bg-white/18 text-white backdrop-blur transition hover:bg-white/28"
                  aria-label="上一周"
                  onClick={() => setAnchorWeek(addDays(anchorWeek, -7))}
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <button
                  className="rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-[#6a3c70] shadow-[0_10px_24px_rgba(90,55,104,.18)] transition hover:-translate-y-0.5"
                  onClick={() => setAnchorWeek(startOfIsoWeek(new Date()))}
                >
                  本周
                </button>
                <button
                  className="grid h-10 w-10 place-items-center rounded-full bg-white/18 text-white backdrop-blur transition hover:bg-white/28"
                  aria-label="下一周"
                  onClick={() => setAnchorWeek(addDays(anchorWeek, 7))}
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
                <button
                  className="grid h-10 w-10 place-items-center rounded-full bg-white text-[#ff915e] shadow-[0_10px_24px_rgba(90,55,104,.16)] transition hover:-translate-y-0.5"
                  aria-label="切换深色模式"
                  onClick={() => setDark((value) => !value)}
                >
                  {dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
                </button>
              </div>
            </div>
          </header>

          <div className="grid min-h-0 flex-1 gap-5 overflow-y-auto p-5 [scrollbar-width:none] lg:grid-cols-[minmax(0,1fr)_320px] lg:p-7 [&::-webkit-scrollbar]:hidden">
            <section className="min-w-0">
              <div className="mb-4 grid gap-4 sm:grid-cols-3">
                <MetricCard label="Screenshots" value={String(totalImages).padStart(2, "0")} icon={<ImagePlus className="h-5 w-5" />} />
                <MetricCard label="Terminology" value={String(allTerms.length).padStart(2, "0")} icon={<Sparkles className="h-5 w-5" />} />
                <MetricCard label="Active Day" value={dayCells.find((day) => day.key === selectedDay)?.label ?? "周一"} icon={<Bell className="h-5 w-5" />} />
              </div>

              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {dayCells.map((day) => (
                  <DayCard
                    key={day.key}
                    day={day}
                    date={dates[day.key]}
                    weekendEnd={day.key === "weekend" ? addDays(dates.weekend, 1) : undefined}
                    images={board.images[day.key]}
                    selected={selectedDay === day.key}
                    onSelect={() => setSelectedDay(day.key)}
                    onFiles={(files) => addFiles(files, day.key)}
                    onPasteFiles={(files) => addFiles(files, day.key)}
                    onCopyTerm={copyTerm}
                    onDeleteImage={deleteImage}
                    onDeleteTerm={deleteTerm}
                  />
                ))}
              </div>
            </section>

            <aside className="grid content-start gap-4">
              <section className="rounded-[24px] bg-white/94 p-4 text-[#4a2a13] shadow-[0_18px_42px_rgba(27,20,76,.2)]">
                <div className="mb-3 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-semibold text-[#7d5530]">Terminology</p>
                    <h2 className="font-journal text-xl text-[#3c2415]">本周关键词</h2>
                  </div>
                  <Search className="h-5 w-5 text-[#d99734]" />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {allTerms.map((term) => (
                    <button
                      key={term}
                      className="min-h-10 rounded-[7px] border border-[#f2c64d] bg-[#fff8dc] px-3 text-left font-journal text-[15px] text-[#40250c] shadow-[0_4px_10px_rgba(215,151,38,.12)] transition hover:-translate-y-0.5 hover:bg-[#fff0ba]"
                      onClick={() => void copyTerm(term)}
                    >
                      {term}
                    </button>
                  ))}
                </div>
              </section>

              <section className="overflow-hidden rounded-[24px] bg-white/92 text-[#3c2415] shadow-[0_18px_42px_rgba(27,20,76,.18)]">
                <div
                  className="flex cursor-ns-resize justify-center py-2 text-[#c19966]"
                  onPointerDown={beginResize}
                >
                  <span className="h-1.5 w-14 rounded-full bg-current opacity-60" />
                </div>
                <div className="px-4 pb-4" style={{ height: board.noteHeight }}>
                  <Textarea
                    value={board.notes}
                    onChange={(event) =>
                      patchBoard((week) => ({ ...week, notes: event.target.value }))
                    }
                    className="h-full resize-none border-0 bg-transparent font-journal text-sm leading-6 text-[#3c2415] shadow-none placeholder:text-[#a48469] focus-visible:ring-0"
                    placeholder="记录这周的配色、版式、材质和灵感片段..."
                  />
                </div>
              </section>
            </aside>
          </div>
        </section>
      </div>

      <AnimatePresence>
        {copied && (
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 14 }}
            className="fixed bottom-5 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-medium text-[#593412] shadow-[0_16px_32px_rgba(28,17,64,.26)]"
          >
            <Clipboard className="h-4 w-4 text-[#ff965a]" />
            已复制「{copied}」
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}

function Sidebar({
  selectedDay,
  onSelectDay
}: {
  selectedDay: DayKey;
  onSelectDay: (day: DayKey) => void;
}) {
  return (
    <nav className="hidden w-[86px] shrink-0 flex-col items-center justify-between rounded-[30px] bg-white/92 px-3 py-5 text-[#777091] shadow-[0_30px_70px_rgba(17,14,55,.22)] lg:flex">
      <div className="grid gap-3">
        <NavButton icon={<Home className="h-5 w-5" />} label="Home" active={selectedDay === "mon"} onClick={() => onSelectDay("mon")} />
        <NavButton icon={<Layers3 className="h-5 w-5" />} label="Week" active={selectedDay === "wed"} onClick={() => onSelectDay("wed")} />
        <NavButton icon={<Bell className="h-5 w-5" />} label="Terms" active={selectedDay === "fri"} onClick={() => onSelectDay("fri")} />
        <NavButton icon={<UserRound className="h-5 w-5" />} label="Board" active={selectedDay === "weekend"} onClick={() => onSelectDay("weekend")} />
      </div>
      <button className="rounded-full bg-[#f2eff8] px-3 py-1 text-[11px] text-[#9a8fb9]">GY9</button>
    </nav>
  );
}

function MetricCard({ label, value, icon }: { label: string; value: string; icon: React.ReactNode }) {
  return (
    <div className="rounded-[20px] bg-white/16 p-4 text-white shadow-[0_16px_34px_rgba(24,19,77,.2)] backdrop-blur">
      <div className="mb-4 flex items-center justify-between text-white/74">
        <span className="text-xs font-semibold uppercase tracking-[.12em]">{label}</span>
        {icon}
      </div>
      <p className="font-journal text-3xl leading-none">{value}</p>
    </div>
  );
}

type DayCardProps = {
  day: DayCell;
  date: Date;
  weekendEnd?: Date;
  images: MoodImage[];
  selected: boolean;
  onSelect: () => void;
  onFiles: (files: File[]) => void;
  onPasteFiles: (files: File[]) => void;
  onCopyTerm: (term: string) => void;
  onDeleteImage: (id: string) => void;
  onDeleteTerm: (imageId: string, term: string) => void;
};

function DayCard({
  day,
  date,
  weekendEnd,
  images,
  selected,
  onSelect,
  onFiles,
  onPasteFiles,
  onCopyTerm,
  onDeleteImage,
  onDeleteTerm
}: DayCardProps) {
  const inputId = `upload-${day.key}`;
  const latest = images[0];
  const terms = latest?.terms.length ? latest.terms : fallbackTerms.slice(0, 4);

  return (
    <motion.section
      layout
      className={cn(
        "group relative min-h-[230px] overflow-visible rounded-[18px] bg-gradient-to-br p-4 shadow-[0_20px_42px_rgba(24,19,77,.24)] transition",
        day.gradient,
        selected && "ring-2 ring-white/90"
      )}
      onClick={onSelect}
      tabIndex={0}
      onPaste={(event) => {
        const files = getClipboardImageFiles(event.clipboardData);
        if (files.length) {
          event.preventDefault();
          event.stopPropagation();
          onSelect();
          onPasteFiles(files);
        }
      }}
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        onSelect();
        onFiles([...event.dataTransfer.files]);
      }}
    >
      <span className={cn("absolute -right-2 top-1/2 h-6 w-6 rounded-full shadow-[0_7px_16px_rgba(91,48,43,.22)]", day.accent)} />
      <div className="relative z-10 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-[11px] font-semibold uppercase tracking-[.08em] text-white/84">{day.title}</p>
          <h3 className="mt-1 font-journal text-2xl leading-none text-white">{day.label}</h3>
          <p className="mt-1 text-xs text-white/72">
            {formatDate(date)}
            {weekendEnd ? ` - ${formatDate(weekendEnd)}` : ""}
          </p>
        </div>
        <label htmlFor={inputId} onClick={(event) => event.stopPropagation()}>
          <input
            id={inputId}
            className="sr-only"
            type="file"
            accept="image/*"
            multiple
            onChange={(event) => {
              onSelect();
              onFiles([...(event.target.files ?? [])]);
              event.currentTarget.value = "";
            }}
          />
          <span className="grid h-9 w-9 cursor-pointer place-items-center rounded-full bg-white/18 text-white backdrop-blur transition hover:bg-white/28">
            <Plus className="h-5 w-5" />
          </span>
        </label>
      </div>

      {latest ? (
        <ImagePreview
          image={latest}
          terms={terms}
          onCopyTerm={onCopyTerm}
          onDeleteImage={onDeleteImage}
          onDeleteTerm={onDeleteTerm}
        />
      ) : (
        <div className="relative z-10 mt-8 rounded-[14px] border border-white/26 bg-white/12 px-3 py-6 text-center text-sm text-white/78 backdrop-blur">
          <ImagePlus className="mx-auto mb-2 h-5 w-5" />
          粘贴 / 拖入截图
        </div>
      )}

      {images.length > 1 && (
        <span className="absolute bottom-4 right-4 rounded-full bg-white/18 px-2.5 py-1 text-xs text-white/78 backdrop-blur">
          +{images.length - 1}
        </span>
      )}
    </motion.section>
  );
}

function ImagePreview({
  image,
  terms,
  onCopyTerm,
  onDeleteImage,
  onDeleteTerm
}: {
  image: MoodImage;
  terms: string[];
  onCopyTerm: (term: string) => void;
  onDeleteImage: (id: string) => void;
  onDeleteTerm: (imageId: string, term: string) => void;
}) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setFailed(false);
    setLoaded(false);
  }, [image.src]);

  return (
    <div className="relative z-10 mt-4">
      <div
        className="relative h-28 overflow-hidden rounded-[14px] border border-white/30 bg-[#fff7df] shadow-inner"
        style={{
          backgroundImage:
            "linear-gradient(45deg, rgba(255,255,255,.58) 25%, transparent 25%), linear-gradient(-45deg, rgba(255,255,255,.58) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(255,255,255,.58) 75%), linear-gradient(-45deg, transparent 75%, rgba(255,255,255,.58) 75%)",
          backgroundPosition: "0 0, 0 8px, 8px -8px, -8px 0",
          backgroundSize: "16px 16px"
        }}
      >
        {!failed ? (
          <img
            key={image.src}
            src={image.src}
            alt={image.name}
            className="relative z-10 h-full w-full object-contain"
            loading="eager"
            onLoad={() => setLoaded(true)}
            onError={() => setFailed(true)}
          />
        ) : (
          <div className="relative z-10 grid h-full place-items-center px-3 text-center text-xs text-[#6b3a13]">
            缩略图加载失败：{image.debug ?? "未知图片"}
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/34 to-transparent" />
        {!loaded && !failed && (
          <div className="absolute inset-0 z-20 grid place-items-center bg-black/10 text-xs text-white">
            读取缩略图...
          </div>
        )}
        <span className="absolute bottom-2 right-2 z-30 rounded-full bg-black/28 px-2 py-0.5 text-[10px] text-white/86 backdrop-blur">
          {loaded ? "已显示" : image.debug ?? "预览中"}
        </span>
        <button
          className="absolute right-2 top-2 z-30 grid h-7 w-7 place-items-center rounded-full bg-black/28 text-white opacity-0 backdrop-blur transition group-hover:opacity-100"
          aria-label="删除图片"
          onClick={(event) => {
            event.stopPropagation();
            onDeleteImage(image.id);
          }}
        >
          <Trash2 className="h-4 w-4" />
        </button>
        {image.status === "analyzing" && (
          <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-full bg-white/18 px-2 py-1 text-xs text-white backdrop-blur">
            <Sparkles className="h-3.5 w-3.5 animate-pulse" />
            生成中
          </span>
        )}
      </div>

      <div className="group/tags relative mt-3">
        <button
          className="inline-flex max-w-full items-center gap-1 rounded-full bg-white/20 px-3 py-1.5 text-xs font-medium text-white backdrop-blur transition hover:bg-white/28"
          onClick={(event) => {
            event.stopPropagation();
            if (terms[0]) void onCopyTerm(terms[0]);
          }}
        >
          <span className="truncate">{terms[0]}</span>
          <span>+{Math.max(terms.length - 1, 0)}</span>
        </button>
        <button
          className="ml-2 inline-flex h-7 w-7 items-center justify-center rounded-full bg-white/20 text-white backdrop-blur transition hover:bg-white/30"
          aria-label="复制该图片的所有关键词"
          title="复制全部关键词"
          onClick={(event) => {
            event.stopPropagation();
            void onCopyTerm(terms.join(" "));
          }}
        >
          <Copy className="h-3.5 w-3.5" />
        </button>

        <div className="max-h-0 overflow-hidden opacity-0 transition-all duration-200 group-hover/tags:max-h-72 group-hover/tags:opacity-100">
          <div className="mt-2 grid grid-cols-2 gap-1.5 rounded-[14px] bg-[#fff7d8] p-2 shadow-[0_14px_28px_rgba(27,20,76,.2)]">
            {terms.map((term) => (
              <button
                key={term}
                className="group/term flex min-h-8 items-center justify-between gap-1 rounded-[7px] border border-[#f2c64d] bg-[#fff8dc] px-2 text-left font-journal text-[13px] text-[#40250c] transition hover:bg-[#fff0ba]"
                onClick={(event) => {
                  event.stopPropagation();
                  void onCopyTerm(term);
                }}
              >
                <span className="truncate">{term}</span>
                {image.terms.length > 0 ? (
                  <span
                    role="button"
                    tabIndex={0}
                    className="grid h-4 w-4 shrink-0 place-items-center rounded-full opacity-0 transition hover:bg-[#f7d970] group-hover/term:opacity-100"
                    onClick={(event) => {
                      event.stopPropagation();
                      onDeleteTerm(image.id, term);
                    }}
                  >
                    <X className="h-3 w-3" />
                  </span>
                ) : (
                  <Copy className="h-3 w-3 shrink-0 opacity-60" />
                )}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function NavButton({
  icon,
  label,
  active,
  onClick
}: {
  icon: React.ReactNode;
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      className={cn(
        "flex h-[58px] w-[58px] flex-col items-center justify-center gap-1 rounded-[18px] transition",
        active ? "bg-[#f4effb] text-[#5643a6]" : "text-[#a49db6] hover:bg-[#f7f3fb] hover:text-[#6d5fb2]"
      )}
      onClick={onClick}
    >
      {icon}
      <span className="text-[10px]">{label}</span>
    </button>
  );
}
