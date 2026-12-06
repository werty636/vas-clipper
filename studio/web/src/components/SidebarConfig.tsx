import React, { useRef, useState } from "react";
import {
  Ban,
  Clapperboard,
  Crosshair,
  Folder,
  FolderOpen,
  Info,
  Loader2,
  Plus,
  Radio,
  RefreshCw,
  Search,
  Settings,
  Trash2,
  Wand2,
} from "lucide-react";
import type { AssetsInfo, HealthInfo, Preset, RetentionPreset, StudioConfig } from "../types";
import { HelpTip } from "./HelpTip";
import { FX_GROUP, FX_GROUPS, FxGlyph } from "./FxGlyph";

const FALLBACK_RETENTION_PRESETS: RetentionPreset[] = [
  { id: "ring_escape", name: "Побег из колец", description: "Шарик пробивает вращающиеся кольца с искрами.", accent: "#22D3EE" },
  { id: "duplicator_traps", name: "Ловушки-размножители", description: "Встречные дуги в круге размножают шарики.", accent: "#F472B6" },
  { id: "spike_shaft", name: "Шахта с шипами", description: "Коридор с шипами и зелёным выходом снизу.", accent: "#34D399" },
  { id: "spiral_pipe", name: "Множители (спираль)", description: "Шарики катятся по трубам через x2/x3.", accent: "#FBBF24" },
  { id: "breaker_cluster", name: "Разбивалка", description: "Биток разбивает цветной кластер в круге.", accent: "#FB7185" },
  { id: "laser_battle", name: "Лазерные битвы", description: "Светящиеся секторы вытесняют друг друга.", accent: "#A78BFA" },
  { id: "core_rings", name: "Кольца с мишенью", description: "Неоновый след и пульсирующее ядро.", accent: "#F97316" },
  { id: "neon_rings", name: "Неоновые кольца", description: "Шарик со шлейфом внутри встречных колец.", accent: "#38BDF8" },
];

export type NavTab = "studio" | "projects" | "streamers" | "settings";

interface Props {
  tab: NavTab;
  onTabChange: (t: NavTab) => void;
  config: StudioConfig;
  onChange: (patch: Partial<StudioConfig>) => void;
  assets: AssetsInfo | null;
  onRefreshBanners: () => Promise<void>;
  onUploadBanner: (file: File) => Promise<void>;
  onOpenBannersFolder: () => Promise<void>;
  presets: Preset[];
  onSavePreset: (name: string) => Promise<void>;
  onApplyPreset: (preset: Preset) => void;
  onDeletePreset: (id: string) => Promise<void>;
  onAutoWebcam: () => Promise<void>;
  onOpenWebcamPicker: () => void;
  webcamFrameUrl: string | null;
  webcamLoading: boolean;
  webcamStatus: string;
  health: HealthInfo | null;
}

type PanelId = "fx" | "crop" | "subs" | "banner" | "text";

const PANELS: { id: PanelId; label: string; title: string }[] = [
  { id: "fx", label: "Залипайки", title: "Эффекты и залипайки" },
  { id: "crop", label: "Кадр", title: "Формат кадра 9:16" },
  { id: "subs", label: "Субтитры", title: "Субтитры" },
  { id: "banner", label: "Баннер", title: "Баннер" },
  { id: "text", label: "Хук и стили", title: "Хук и пресеты" },
];

function Section({ title, open, children }: { title?: string; open: boolean; children: React.ReactNode }) {
  if (!open) return null;
  return (
    <section className="space-y-3">
      {title && <h3 className="text-xs font-semibold text-slate-300">{title}</h3>}
      {children}
    </section>
  );
}

export const SidebarConfig: React.FC<Props> = ({
  tab,
  onTabChange,
  config,
  onChange,
  assets,
  onRefreshBanners,
  onUploadBanner,
  onOpenBannersFolder,
  presets,
  onSavePreset,
  onApplyPreset,
  onDeletePreset,
  onAutoWebcam,
  onOpenWebcamPicker,
  webcamFrameUrl,
  webcamLoading,
  webcamStatus,
  health,
}) => {
  const [panel, setPanel] = useState<PanelId>("fx");
  const [presetName, setPresetName] = useState("");
  const [presetErr, setPresetErr] = useState("");
  const [bannerBusy, setBannerBusy] = useState(false);
  const [bannerErr, setBannerErr] = useState("");
  const bannerInputRef = useRef<HTMLInputElement | null>(null);

  const fonts = assets?.fonts || ["Montserrat ExtraBold", "Arial", "Impact", "Segoe UI", "Verdana"];
  const accents = assets?.accents || [
    { name: "Жёлтый", hex: "#FFE24A" },
    { name: "Белый", hex: "#FFFFFF" },
    { name: "Голубой", hex: "#3DC8FF" },
    { name: "Зелёный", hex: "#6BFF8C" },
    { name: "Розовый", hex: "#FF5C8A" },
    { name: "Оранжевый", hex: "#FF8A3D" },
  ];
  const banners = assets?.banners || [];
  const retentionPresets = assets?.retention_presets?.length ? assets.retention_presets : FALLBACK_RETENTION_PRESETS;
  const retentionPreviewVer = assets?.retention_preview_version || "2";
  const isMovies = config.source_mode === "movies";

  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("all");
  const activePanel = PANELS.find((p) => p.id === panel)!;
  const visibleFx = retentionPresets.filter(
    (rp) =>
      (group === "all" || FX_GROUP[rp.id] === group) &&
      rp.name.toLowerCase().includes(query.trim().toLowerCase())
  );

  return (
    <>
      <nav className="nav-rail" aria-label="Разделы">
        {[
          { id: "studio" as const, label: "Студия", icon: <Clapperboard /> },
          { id: "projects" as const, label: "Проекты", icon: <Folder /> },
          { id: "streamers" as const, label: "Стримеры", icon: <Radio /> },
          { id: "settings" as const, label: "Настройки", icon: <Settings /> },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onTabChange(item.id)}
            aria-current={tab === item.id ? "page" : undefined}
            className="nav-item"
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
        <div className="nav-version">
          <Info />
          <span>Vas Clipper<br />v{health?.app_version || "3.0.0"}</span>
        </div>
      </nav>

      {tab === "studio" && (
      <aside className="library">
        <div className="px-4 pt-4 pb-3 space-y-3">
          <h2 className="panel-title">{activePanel.title}</h2>
          <div className="chips" role="tablist">
            {PANELS.map((p) => (
              <button key={p.id} type="button" role="tab" aria-selected={panel === p.id} className="chip" onClick={() => setPanel(p.id)}>
                {p.label}
              </button>
            ))}
          </div>
        </div>
        <div className="flex-1 overflow-y-auto px-4 pb-4 space-y-5">
          <Section open={panel === "fx"}>
            {isMovies ? (
              <p className="text-xs text-slate-400 leading-relaxed">В режиме «Фильмы» залипайки недоступны. Переключите тип источника, чтобы выбрать эффект.</p>
            ) : (
              <>
                <label className="search-box">
                  <Search />
                  <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Поиск эффектов…" />
                </label>
                <div className="chips">
                  {FX_GROUPS.map((g) => (
                    <button key={g.id} type="button" aria-pressed={group === g.id} className="chip chip-sm" onClick={() => setGroup(g.id)}>
                      {g.label}
                    </button>
                  ))}
                </div>
                <div className="fx-grid">
                  {group === "all" && !query.trim() && (
                    <button type="button" className="fx-card fx-card-wide" aria-pressed={!config.retention_preset} onClick={() => onChange({ retention_preset: "" })}>
                      <Ban />
                      <span>Без эффекта</span>
                    </button>
                  )}
                  {visibleFx.map((rp) => (
                    <button
                      key={rp.id}
                      type="button"
                      className="fx-card"
                      title={rp.description}
                      aria-pressed={config.retention_preset === rp.id}
                      onClick={() => onChange({ retention_preset: config.retention_preset === rp.id ? "" : rp.id })}
                    >
                      <FxGlyph id={rp.id} />
                      <span>{rp.name}</span>
                    </button>
                  ))}
                </div>
                {visibleFx.length === 0 && <p className="text-xs text-slate-500 text-center py-4">Ничего не найдено</p>}
              </>
            )}
          </Section>
          <Section open={panel === "crop"}>
            <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1">
              <span>Способ заполнения экрана</span>
              <HelpTip title="Форматы кадра 9:16">
                <p><strong>Кроп:</strong> приближает центр видео в 9:16 без полей.</p>
                <p><strong>Размытие:</strong> оставляет кадр целиком по центру, а края сверху и снизу заполняет размытым фоном.</p>
                <p><strong>Умный кроп:</strong> плавно ведёт камеру за лицом говорящего.</p>
                {!isMovies && <p><strong>Сплит-вебка:</strong> вебка сверху + основной экран снизу.</p>}
              </HelpTip>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {[
                { id: "center" as const, label: "Кроп" },
                { id: "blur" as const, label: "Размытие" },
                { id: "auto" as const, label: "Умный кроп" },
                ...(isMovies ? [] : [{ id: "split" as const, label: "Сплит-вебка" }]),
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onChange({ crop_mode: m.id })}
                  className={`py-1.5 px-2 rounded-lg text-xs font-medium border transition ${
                    config.crop_mode === m.id
                      ? "bg-violet-600/20 border-violet-500 text-violet-200"
                      : "bg-[#0c0c0e] border-[#27282c] text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {isMovies && (
              <div className="pt-2 border-t border-[#27282c]/70 flex items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={config.movie_autocrop !== false}
                    onChange={(e) => onChange({ movie_autocrop: e.target.checked })}
                    className="rounded border-[#27282c] bg-[#0c0c0e]"
                  />
                  Автообрезка чёрных полос
                </label>
                <HelpTip title="Автообрезка чёрных полос">
                  Автоматически находит широкие чёрные поля (letterbox) сверху и снизу фильма через FFmpeg и убирает их перед кадрированием в 9:16.
                </HelpTip>
              </div>
            )}

            {!isMovies && config.crop_mode === "split" && (
              <div className="space-y-2 pt-1 border-t border-[#27282c]/70">
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => onChange({ cam_top: true })}
                    className={`py-1 rounded-lg text-[11px] border ${
                      config.cam_top
                        ? "bg-violet-600/20 border-violet-500 text-violet-200"
                        : "bg-[#0c0c0e] border-[#27282c] text-slate-400"
                    }`}
                  >
                    Вебка сверху
                  </button>
                  <button
                    type="button"
                    onClick={() => onChange({ cam_top: false })}
                    className={`py-1 rounded-lg text-[11px] border ${
                      !config.cam_top
                        ? "bg-violet-600/20 border-violet-500 text-violet-200"
                        : "bg-[#0c0c0e] border-[#27282c] text-slate-400"
                    }`}
                  >
                    Вебка снизу
                  </button>
                </div>

                <div>
                  <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                    <span className="inline-flex items-center gap-1">
                      Доля вебки
                      <HelpTip title="Размер веб-камеры в сплите">
                        Какую долю высоты кадра 9:16 занимает блок с веб-камерой (обычно 30–40%).
                      </HelpTip>
                    </span>
                    <span className="text-slate-200 font-medium">{config.cam_pct}%</span>
                  </div>
                  <input
                    type="range"
                    min={25}
                    max={50}
                    value={config.cam_pct}
                    onChange={(e) => onChange({ cam_pct: Number(e.target.value) })}
                    className="w-full"
                  />
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    disabled={webcamLoading}
                    onClick={onOpenWebcamPicker}
                    className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg text-[11px] font-medium bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-ink transition"
                    title="Открыть кадр видео и обвести вебку мышью"
                  >
                    <Crosshair className="w-3.5 h-3.5 shrink-0" />
                    На кадре
                  </button>
                  <button
                    type="button"
                    disabled={webcamLoading}
                    onClick={onAutoWebcam}
                    className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg text-[11px] font-medium bg-[#1e1f22] hover:bg-[#2a2b2f] border border-[#37383d] disabled:opacity-50 text-slate-200 transition"
                    title="Автоматически найти вебку через OpenCV"
                  >
                    <Wand2 className="w-3.5 h-3.5 shrink-0" />
                    {webcamLoading ? "Поиск…" : "Авто-вебка"}
                  </button>
                </div>

                {webcamFrameUrl && (
                  <button
                    type="button"
                    onClick={onOpenWebcamPicker}
                    className="relative w-full aspect-video rounded-lg overflow-hidden border border-[#37383d] bg-[#050506] group block"
                    title="Нажмите, чтобы поправить выделение вебки на кадре"
                  >
                    <img
                      src={webcamFrameUrl}
                      alt="Выбранная область вебки"
                      className="w-full h-full object-cover"
                    />
                    <div
                      className="absolute border-2 border-emerald-400 bg-emerald-400/15"
                      style={{
                        left: `${config.webcam_region[0] * 100}%`,
                        top: `${config.webcam_region[1] * 100}%`,
                        width: `${config.webcam_region[2] * 100}%`,
                        height: `${config.webcam_region[3] * 100}%`,
                      }}
                    />
                    <span className="absolute inset-x-0 bottom-0 py-0.5 bg-black/65 text-[10px] text-slate-200 opacity-0 group-hover:opacity-100 transition">
                      Нажмите, чтобы выделить заново
                    </span>
                  </button>
                )}

                <div className="text-[11px] leading-snug space-y-1">
                  {webcamStatus ? (
                    <p className="text-slate-300">{webcamStatus}</p>
                  ) : config.webcam_locked ? (
                    <p className="text-emerald-400/90">
                      Область: {config.webcam_region.map((v) => v.toFixed(2)).join(", ")}
                    </p>
                  ) : (
                    <p className="text-slate-400">
                      Найдётся автоматически до рендера, либо укажите вручную кнопкой «На кадре».
                    </p>
                  )}
                  {config.webcam_locked && (
                    <button
                      type="button"
                      onClick={() => onChange({ webcam_locked: false })}
                      className="text-[10px] text-slate-400 hover:text-slate-200 underline"
                    >
                      Сбросить на автопоиск до рендера
                    </button>
                  )}
                </div>
              </div>
            )}

          </Section>

          <Section open={panel === "subs"}>
            <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1">
              <span>Стиль текста на видео</span>
              <HelpTip title="Субтитры">
                <p><strong>Караоке:</strong> крупно подсвечивает каждое произносимое слово.</p>
                <p><strong>Фразы:</strong> выводит готовые фразы по 3–4 слова.</p>
                <p><strong>Выкл:</strong> не накладывать субтитры (текст всё равно распознаётся для автопоиска моментов).</p>
              </HelpTip>
            </div>
            <div className="grid grid-cols-3 gap-1">
              {(["Караоке", "Фразы", "Выкл"] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => onChange({ sub_style: st })}
                  className={`py-1.5 rounded-lg text-xs font-medium border transition ${
                    config.sub_style === st
                      ? "bg-violet-600/20 border-violet-500 text-violet-200"
                      : "bg-[#0c0c0e] border-[#27282c] text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            {config.sub_style !== "Выкл" && (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Шрифт</label>
                    <select
                      value={config.sub_font}
                      onChange={(e) => onChange({ sub_font: e.target.value })}
                      className="w-full bg-[#0c0c0e] border border-[#27282c] rounded-lg px-2 py-1.5 text-xs text-slate-200"
                    >
                      {fonts.map((f) => (
                        <option key={f} value={f}>{f}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="flex items-center gap-1 text-[11px] text-slate-400 mb-1">
                      <span>Модель / Язык</span>
                      <HelpTip title="Модель распознавания речи (Whisper)">
                        <p><strong>tiny / base:</strong> очень быстро, подходит для чёткой речи.</p>
                        <p><strong>small:</strong> лучший баланс скорости и качества для русского языка.</p>
                        <p><strong>medium:</strong> максимальная точность, но требует больше времени и ОЗУ.</p>
                      </HelpTip>
                    </label>
                    <div className="flex gap-1">
                      <select
                        value={config.sub_model}
                        onChange={(e) => onChange({ sub_model: e.target.value })}
                        className="w-1/2 bg-[#0c0c0e] border border-[#27282c] rounded-lg px-1.5 py-1.5 text-xs text-slate-200"
                      >
                        {["tiny", "base", "small", "medium"].map((m) => (
                          <option key={m} value={m}>{m}</option>
                        ))}
                      </select>
                      <select
                        value={config.sub_lang || ""}
                        onChange={(e) => onChange({ sub_lang: e.target.value || null })}
                        className="w-1/2 bg-[#0c0c0e] border border-[#27282c] rounded-lg px-1.5 py-1.5 text-xs text-slate-200"
                      >
                        <option value="">Авто</option>
                        <option value="ru">RU</option>
                        <option value="en">EN</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                    <span>Размер шрифта</span>
                    <span className="text-slate-200">{config.sub_size} px</span>
                  </div>
                  <input
                    type="range"
                    min={48}
                    max={140}
                    value={config.sub_size}
                    onChange={(e) => onChange({ sub_size: Number(e.target.value) })}
                    className="w-full"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                    <span>Позиция Y (отступ снизу)</span>
                    <span className="text-slate-200">{config.sub_margin_v} px</span>
                  </div>
                  <input
                    type="range"
                    min={120}
                    max={1600}
                    value={config.sub_margin_v}
                    onChange={(e) => onChange({ sub_margin_v: Number(e.target.value) })}
                    className="w-full"
                  />
                </div>

                {config.sub_style === "Караоке" && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] text-slate-400">Цвет акцента</span>
                      <label className="flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={config.sub_caps}
                          onChange={(e) => onChange({ sub_caps: e.target.checked })}
                          className="rounded border-[#27282c] bg-[#0c0c0e]"
                        />
                        КАПС
                      </label>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {accents.map((a) => (
                        <button
                          key={a.name}
                          type="button"
                          onClick={() => onChange({ sub_accent: a.name })}
                          title={a.name}
                          className={`w-6 h-6 rounded-full border-2 transition ${
                            config.sub_accent === a.name ? "border-white scale-110" : "border-transparent opacity-75 hover:opacity-100"
                          }`}
                          style={{ backgroundColor: a.hex }}
                        />
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </Section>

          <Section open={panel === "banner"}>
            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>Файл из папки баннеров</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={bannerBusy}
                    onClick={async () => {
                      setBannerBusy(true);
                      setBannerErr("");
                      try {
                        await onRefreshBanners();
                      } catch (e) {
                        setBannerErr((e as Error).message);
                      } finally {
                        setBannerBusy(false);
                      }
                    }}
                    className="p-1 rounded-md bg-[#0c0c0e] hover:bg-[#2a2b2f] border border-[#27282c] text-slate-300 disabled:opacity-50"
                    title="Обновить список баннеров с диска"
                  >
                    <RefreshCw className={`w-3 h-3 ${bannerBusy ? "animate-spin" : ""}`} />
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      setBannerErr("");
                      try {
                        await onOpenBannersFolder();
                      } catch (e) {
                        setBannerErr((e as Error).message);
                      }
                    }}
                    className="p-1 rounded-md bg-[#0c0c0e] hover:bg-[#2a2b2f] border border-[#27282c] text-slate-300"
                    title="Открыть папку баннеров в Проводнике"
                  >
                    <FolderOpen className="w-3 h-3" />
                  </button>
                </div>
              </div>
              <select
                value={config.banner_file}
                onChange={(e) => onChange({ banner_file: e.target.value })}
                className="w-full bg-[#0c0c0e] border border-[#27282c] rounded-lg px-2 py-1.5 text-xs text-slate-200"
              >
                <option value="">Без баннера</option>
                {banners.map((b) => (
                  <option key={b.name} value={b.name}>{b.name}</option>
                ))}
              </select>
              <input
                ref={bannerInputRef}
                type="file"
                accept=".png,.jpg,.jpeg,.webp,.gif,.mp4,.webm,.mov"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  setBannerBusy(true);
                  setBannerErr("");
                  try {
                    await onUploadBanner(file);
                  } catch (err) {
                    setBannerErr((err as Error).message);
                  } finally {
                    setBannerBusy(false);
                  }
                }}
              />
              <button
                type="button"
                disabled={bannerBusy}
                onClick={() => bannerInputRef.current?.click()}
                className="w-full py-1.5 px-2.5 rounded-lg bg-[#1e1f22] hover:bg-violet-600/25 border border-[#37383d] text-[11px] font-medium text-slate-200 flex items-center justify-center gap-1.5 disabled:opacity-50 transition"
              >
                {bannerBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5 text-violet-400" />}
                Загрузить баннер
              </button>
              {bannerErr && <p className="text-[11px] text-red-400">{bannerErr}</p>}
            </div>

            {config.banner_file && (
              <>
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>Режим показа</span>
                    <HelpTip title="Режимы показа баннера">
                      <p><strong>Постоянный:</strong> баннер виден и зациклен на протяжении всего клипа.</p>
                      <p><strong>Вставка 10–20 с:</strong> баннер выезжает 1 раз в окне 10–20 сек со своей озвучкой.</p>
                    </HelpTip>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => onChange({ banner_mode: "loop" })}
                      className={`py-1.5 px-2 rounded-lg text-[11px] border ${
                        config.banner_mode === "loop"
                          ? "bg-violet-600/20 border-violet-500 text-violet-200"
                          : "bg-[#0c0c0e] border-[#27282c] text-slate-400"
                      }`}
                    >
                      Постоянный
                    </button>
                    <button
                      type="button"
                      onClick={() => onChange({ banner_mode: "timed" })}
                      className={`py-1.5 px-2 rounded-lg text-[11px] border ${
                        config.banner_mode === "timed"
                          ? "bg-violet-600/20 border-violet-500 text-violet-200"
                          : "bg-[#0c0c0e] border-[#27282c] text-slate-400"
                      }`}
                    >
                      Вставка 10–20 с
                    </button>
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                    <span>Масштаб (% ширины)</span>
                    <span className="text-slate-200">{config.banner_scale}%</span>
                  </div>
                  <input
                    type="range"
                    min={15}
                    max={100}
                    value={config.banner_scale}
                    onChange={(e) => onChange({ banner_scale: Number(e.target.value) })}
                    className="w-full"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                    <span>Позиция Y (центр)</span>
                    <span className="text-slate-200">{config.banner_y} px</span>
                  </div>
                  <input
                    type="range"
                    min={120}
                    max={1800}
                    value={config.banner_y}
                    onChange={(e) => onChange({ banner_y: Number(e.target.value) })}
                    className="w-full"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="flex items-center gap-1 text-[11px] text-slate-400 mb-1">
                      <span>Удаление фона</span>
                      <HelpTip title="Прозрачность баннера">
                        Убирает однотонный зелёный (хромакей) или чёрный фон у видео-баннера. Для PNG/GIF с альфа-каналом оставьте «Выкл».
                      </HelpTip>
                    </label>
                    <select
                      value={config.banner_key_mode}
                      onChange={(e) => onChange({ banner_key_mode: e.target.value as StudioConfig["banner_key_mode"] })}
                      className="w-full bg-[#0c0c0e] border border-[#27282c] rounded-lg px-2 py-1.5 text-xs text-slate-200"
                    >
                      <option value="off">Выкл</option>
                      <option value="green">Зелёный</option>
                      <option value="black">Чёрный</option>
                    </select>
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                      <span className="inline-flex items-center gap-1">
                        Auto-ducking
                        <HelpTip title="Auto-ducking (приглушение фона)">
                          Автоматически приглушает голос в основном видео до выбранной громкости на время звукового баннера.
                        </HelpTip>
                      </span>
                      <span className="text-slate-200">{Math.round(config.banner_duck * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(config.banner_duck * 100)}
                      onChange={(e) => onChange({ banner_duck: Number(e.target.value) / 100 })}
                      className="w-full mt-1"
                    />
                  </div>
                </div>
              </>
            )}
          </Section>

          <Section title="Надпись сверху (хук)" open={panel === "text"}>
            <div className="flex items-center justify-between pt-1">
              <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.hook_enabled}
                  onChange={(e) => onChange({ hook_enabled: e.target.checked })}
                  className="rounded border-[#27282c] bg-[#0c0c0e]"
                />
                Заголовок поверх клипа
              </label>
              <HelpTip title="Надпись сверху (Хук)">
                Крупный текст в верхней части ролика, который удерживает внимание в первые 2–3 секунды. Перетаскивается мышью на превью справа.
              </HelpTip>
            </div>
            {config.hook_enabled && (
              <>
                <input
                  type="text"
                  value={config.hook_text}
                  onChange={(e) => onChange({ hook_text: e.target.value })}
                  placeholder="Например: ЭТО СЛОМАЛО ИГРУ 🔥"
                  className="w-full bg-[#0c0c0e] border border-[#27282c] rounded-lg px-2.5 py-1.5 text-xs text-slate-100"
                />
                <div className="flex items-center gap-2">
                  <div className="flex-1">
                    <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                      <span>Размер</span>
                      <span>{config.hook_size} px</span>
                    </div>
                    <input
                      type="range"
                      min={32}
                      max={110}
                      value={config.hook_size}
                      onChange={(e) => onChange({ hook_size: Number(e.target.value) })}
                      className="w-full"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Цвет</label>
                    <input
                      type="color"
                      value={config.hook_color}
                      onChange={(e) => onChange({ hook_color: e.target.value })}
                      className="w-9 h-7 rounded border border-[#27282c] bg-transparent cursor-pointer"
                    />
                  </div>
                </div>
              </>
            )}
          </Section>

          <Section title="Пресеты оформления" open={panel === "text"}>
            <div className="flex gap-1.5 pt-1">
              <input
                type="text"
                value={presetName}
                onChange={(e) => setPresetName(e.target.value)}
                placeholder="Имя канала / стиля"
                className="flex-1 bg-[#0c0c0e] border border-[#27282c] rounded-lg px-2.5 py-1.5 text-xs text-slate-100"
              />
              <button
                type="button"
                onClick={async () => {
                  if (!presetName.trim()) return;
                  setPresetErr("");
                  try {
                    await onSavePreset(presetName.trim());
                    setPresetName("");
                  } catch (e) {
                    setPresetErr((e as Error).message);
                  }
                }}
                className="px-2.5 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-xs font-medium text-ink"
              >
                Сохранить
              </button>
            </div>
            {presetErr && <p className="text-[11px] text-red-400">{presetErr}</p>}
            {presets.length === 0 ? (
              <p className="text-[11px] text-slate-500">Сохранённых пресетов пока нет.</p>
            ) : (
              <div className="space-y-1 max-h-36 overflow-y-auto">
                {presets.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-1 bg-[#0c0c0e] border border-[#27282c] rounded-lg px-2 py-1.5"
                  >
                    <button
                      type="button"
                      onClick={() => onApplyPreset(p)}
                      className="flex-1 text-left text-xs text-slate-200 hover:text-violet-300 truncate"
                    >
                      {p.name}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        setPresetErr("");
                        try {
                          await onDeletePreset(p.id);
                        } catch (e) {
                          setPresetErr((e as Error).message);
                        }
                      }}
                      className="text-slate-500 hover:text-red-400 p-0.5"
                      title="Удалить пресет"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </Section>
        </div>
      </aside>
      )}
    </>
  );
};
