import React, { useRef, useState } from "react";
import { Download, Trash2, Upload } from "lucide-react";
import { BUILTIN_PRESETS, pickStyle } from "../presets";
import type { Preset, StudioConfig } from "../types";

interface Props {
  presets: Preset[];
  config: StudioConfig;
  onSave: (name: string) => Promise<void>;
  onApplyStyle: (style: Partial<StudioConfig>, name: string) => void;
  onDelete: (id: string) => Promise<void>;
  onImport: (items: Array<{ name: string; config: Partial<StudioConfig> }>) => Promise<number>;
}

export const PresetsPanel: React.FC<Props> = ({ presets, onSave, onApplyStyle, onDelete, onImport }) => {
  const [name, setName] = useState("");
  const [err, setErr] = useState("");
  const [info, setInfo] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const save = async () => {
    const n = name.trim();
    if (!n) return;
    setErr("");
    setInfo("");
    try {
      await onSave(n);
      setName("");
      setInfo(`Пресет «${n}» сохранён`);
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  const exportAll = () => {
    const data = JSON.stringify({ vas_clipper_presets: 1, presets: presets.map((p) => ({ name: p.name, config: pickStyle(p.config) })) }, null, 2);
    const url = URL.createObjectURL(new Blob([data], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "vas-clipper-presets.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  const importFile = async (file: File) => {
    setErr("");
    setInfo("");
    try {
      const parsed = JSON.parse(await file.text());
      const list: Array<{ name: string; config: Partial<StudioConfig> }> = (parsed?.presets ?? []).filter(
        (x: { name?: string; config?: unknown }) => x && typeof x.name === "string" && x.name.trim() && x.config && typeof x.config === "object"
      );
      if (list.length === 0) throw new Error("В файле нет пресетов");
      const n = await onImport(list.map((x) => ({ name: x.name.trim(), config: pickStyle(x.config) })));
      setInfo(`Импортировано пресетов: ${n}`);
    } catch (e) {
      setErr((e as Error).message || "Не удалось прочитать файл");
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-xs font-semibold text-slate-300 mb-2">Готовые стили</h3>
        <div className="grid grid-cols-1 gap-1.5">
          {BUILTIN_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onApplyStyle(p.config, p.name)}
              className="text-left bg-[#0c0c0e] hover:bg-[#17181b] border border-[#27282c] rounded-lg px-3 py-2 transition"
            >
              <div className="text-xs text-slate-100">{p.name}</div>
              <div className="text-[11px] text-slate-500">{p.description}</div>
            </button>
          ))}
        </div>
      </div>

      <div>
        <h3 className="text-xs font-semibold text-slate-300 mb-2">Мои пресеты</h3>
        <div className="flex gap-1.5">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && void save()}
            placeholder="Имя канала / стиля"
            className="flex-1 min-w-0 bg-[#0c0c0e] border border-[#27282c] rounded-lg px-2.5 py-1.5 text-xs text-slate-100"
          />
          <button type="button" onClick={() => void save()} className="shrink-0 px-2.5 py-1.5 rounded-lg bg-white text-black text-xs font-semibold">
            Сохранить
          </button>
        </div>
        <p className="text-[11px] text-slate-500 mt-1">Сохраняет текущие настройки кадра, субтитров, баннера и заголовка. То же имя перезапишет пресет.</p>
        {err && <p className="text-[11px] text-red-400 mt-1">{err}</p>}
        {info && <p className="text-[11px] text-emerald-400 mt-1">{info}</p>}
        {presets.length === 0 ? (
          <p className="text-[11px] text-slate-500 mt-2">Сохранённых пресетов пока нет.</p>
        ) : (
          <div className="space-y-1 mt-2 max-h-48 overflow-y-auto">
            {presets.map((p) => (
              <div key={p.id} className="flex items-center justify-between gap-1 bg-[#0c0c0e] border border-[#27282c] rounded-lg px-2 py-1.5">
                <button type="button" onClick={() => onApplyStyle(pickStyle(p.config), p.name)} className="flex-1 text-left text-xs text-slate-200 hover:text-white truncate">
                  {p.name}
                </button>
                <button
                  type="button"
                  title="Удалить пресет"
                  className="text-slate-500 hover:text-red-400 p-0.5"
                  onClick={async () => {
                    setErr("");
                    try {
                      await onDelete(p.id);
                    } catch (e) {
                      setErr((e as Error).message);
                    }
                  }}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
        <div className="flex gap-1.5 mt-2">
          <button type="button" disabled={presets.length === 0} onClick={exportAll} className="flex-1 px-2 py-1.5 rounded-lg bg-[#17181b] border border-[#27282c] text-[11px] text-slate-200 flex items-center justify-center gap-1.5 disabled:opacity-40">
            <Download className="w-3 h-3" /> Экспорт
          </button>
          <button type="button" onClick={() => fileRef.current?.click()} className="flex-1 px-2 py-1.5 rounded-lg bg-[#17181b] border border-[#27282c] text-[11px] text-slate-200 flex items-center justify-center gap-1.5">
            <Upload className="w-3 h-3" /> Импорт
          </button>
          <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void importFile(f); e.target.value = ""; }} />
        </div>
      </div>
    </div>
  );
};
