import type { Preset, StudioConfig } from "./types";

/** Поля, которые входят в пресет оформления (режим работы и источник не затрагиваются). */
export const STYLE_KEYS: Array<keyof StudioConfig> = [
  "crop_mode", "cam_top", "cam_pct", "separator", "sep_color", "retention_preset",
  "sub_style", "sub_font", "sub_size", "sub_accent", "sub_caps", "sub_margin_v",
  "banner_file", "banner_mode", "banner_y", "banner_scale", "banner_key_mode", "banner_duck",
  "hook_enabled", "hook_text", "hook_size", "hook_color", "hook_y",
];

export interface BuiltinPreset {
  id: string;
  name: string;
  description: string;
  config: Partial<StudioConfig>;
}

export const BUILTIN_PRESETS: BuiltinPreset[] = [
  {
    id: "builtin-classic",
    name: "Классика",
    description: "Жёлтое караоке по центру, размытый фон",
    config: { crop_mode: "blur", sub_style: "Караоке", sub_font: "Montserrat ExtraBold", sub_size: 96, sub_accent: "Жёлтый", sub_caps: true, sub_margin_v: 400, separator: false, hook_enabled: false },
  },
  {
    id: "builtin-neon",
    name: "Неон",
    description: "Голубая подсветка слов, крупный текст",
    config: { crop_mode: "blur", sub_style: "Караоке", sub_font: "Montserrat ExtraBold", sub_size: 104, sub_accent: "Голубой", sub_caps: true, sub_margin_v: 420, separator: false, hook_enabled: false },
  },
  {
    id: "builtin-minimal",
    name: "Минимал",
    description: "Белые фразы без подсветки, компактный текст",
    config: { crop_mode: "center", sub_style: "Фразы", sub_font: "Arial", sub_size: 72, sub_accent: "Белый", sub_caps: false, sub_margin_v: 300, separator: false, hook_enabled: false },
  },
  {
    id: "builtin-meme",
    name: "Мем",
    description: "Розовое караоке и яркий заголовок сверху",
    config: { crop_mode: "blur", sub_style: "Караоке", sub_font: "Impact", sub_size: 110, sub_accent: "Розовый", sub_caps: true, sub_margin_v: 380, separator: false, hook_enabled: true, hook_size: 72, hook_color: "#FFE24A", hook_y: 220 },
  },
  {
    id: "builtin-stream",
    name: "Стрим с камерой",
    description: "Камера сверху, игра снизу, разделитель",
    config: { crop_mode: "split", cam_top: true, cam_pct: 35, separator: true, sep_color: "white", sub_style: "Караоке", sub_font: "Montserrat ExtraBold", sub_size: 88, sub_accent: "Зелёный", sub_caps: true, sub_margin_v: 360, hook_enabled: false },
  },
];

export function pickStyle(config: Partial<StudioConfig>): Partial<StudioConfig> {
  const out: Record<string, unknown> = {};
  for (const k of STYLE_KEYS) {
    if (config[k] !== undefined) out[k] = config[k];
  }
  return out as Partial<StudioConfig>;
}

export interface PresetOption {
  id: string;
  name: string;
  builtin: boolean;
  config: Partial<StudioConfig>;
}

export function allPresetOptions(user: Preset[]): PresetOption[] {
  return [
    ...BUILTIN_PRESETS.map((p) => ({ id: p.id, name: p.name, builtin: true, config: p.config })),
    ...user.map((p) => ({ id: p.id, name: p.name, builtin: false, config: p.config as Partial<StudioConfig> })),
  ];
}
