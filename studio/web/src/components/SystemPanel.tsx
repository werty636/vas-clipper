import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Copy, Download, Loader2, RefreshCw, Stethoscope, XCircle, AlertTriangle } from "lucide-react";
import { api } from "../api";
const errorText = (e: unknown): string => (e instanceof Error ? e.message : String(e));
import type { DiagnosticsInfo, UpdateInfo } from "../types";

const ICON = {
  ok: <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />,
  warn: <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />,
  fail: <XCircle className="w-4 h-4 text-red-400 shrink-0" />,
} as const;

export const SystemPanel: React.FC = () => {
  const [diag, setDiag] = useState<DiagnosticsInfo | null>(null);
  const [diagBusy, setDiagBusy] = useState(false);
  const [diagErr, setDiagErr] = useState("");
  const [copied, setCopied] = useState(false);
  const [upd, setUpd] = useState<UpdateInfo | null>(null);
  const [updBusy, setUpdBusy] = useState(false);
  const [updMsg, setUpdMsg] = useState("");

  const runDiag = useCallback(async () => {
    setDiagBusy(true);
    setDiagErr("");
    try {
      setDiag(await api.diagnostics());
    } catch (e) {
      setDiagErr(errorText(e));
    } finally {
      setDiagBusy(false);
    }
  }, []);

  const checkUpdate = useCallback(async (force: boolean) => {
    setUpdBusy(true);
    setUpdMsg("");
    try {
      setUpd(await api.updateCheck(force));
    } catch (e) {
      setUpdMsg(errorText(e));
    } finally {
      setUpdBusy(false);
    }
  }, []);

  useEffect(() => {
    void checkUpdate(false);
  }, [checkUpdate]);

  const applyUpdate = async () => {
    setUpdMsg("");
    try {
      await api.updateApply();
      setUpdMsg("Обновление запущено в отдельном окне. Когда оно завершится, закройте Vas Clipper и откройте заново.");
    } catch (e) {
      setUpdMsg(errorText(e));
    }
  };

  const copyReport = async () => {
    if (!diag) return;
    try {
      await navigator.clipboard.writeText(diag.report);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setDiagErr("Не удалось скопировать — выделите текст вручную.");
    }
  };

  return (
    <div className={`grid gap-3 ${upd?.configured ? "md:grid-cols-2" : ""}`}>
      {upd?.configured && (
      <div className="rounded-2xl border border-[#27282c] bg-[#111113] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-white">Обновление</h2>
          <button
            type="button"
            disabled={updBusy}
            onClick={() => checkUpdate(true)}
            className="px-2.5 py-1 rounded-lg bg-[#17181b] border border-[#27282c] text-[11px] text-slate-200 flex items-center gap-1.5 disabled:opacity-50"
          >
            {updBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
            Проверить
          </button>
        </div>
        {upd && (
          <div className="text-xs text-slate-300 space-y-1">
            <div>Установлена версия: <b className="text-white">{upd.current}</b></div>
            {upd.error ? (
              <div className="text-amber-300">Не удалось проверить: {upd.error}</div>
            ) : upd.available ? (
              <div className="text-emerald-300">Доступна новая версия: <b>{upd.latest}</b></div>
            ) : (
              <div className="text-slate-400">У вас последняя версия.</div>
            )}
            <div className="text-[11px] text-slate-500">Источник: github.com/{upd.repo} ({upd.branch})</div>
          </div>
        )}
        {upd?.available && (
          upd.can_apply ? (
            <button
              type="button"
              onClick={applyUpdate}
              className="w-full px-3 py-2 rounded-xl bg-white text-black text-xs font-semibold flex items-center justify-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              Обновить до {upd.latest}
            </button>
          ) : (
            <div className="text-[11px] text-slate-400">
              Обновите вручную: в PowerShell выполните <code className="text-slate-200">bocut update</code>
            </div>
          )
        )}
        {updMsg && <div className="text-[11px] text-slate-300">{updMsg}</div>}
      </div>
      )}

      <div className="rounded-2xl border border-[#27282c] bg-[#111113] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-white">Диагностика</h2>
          <div className="flex gap-1.5">
            {diag && (
              <button
                type="button"
                onClick={copyReport}
                className="px-2.5 py-1 rounded-lg bg-[#17181b] border border-[#27282c] text-[11px] text-slate-200 flex items-center gap-1.5"
              >
                <Copy className="w-3 h-3" />
                {copied ? "Скопировано" : "Копировать отчёт"}
              </button>
            )}
            <button
              type="button"
              disabled={diagBusy}
              onClick={runDiag}
              className="px-2.5 py-1 rounded-lg bg-white text-black text-[11px] font-semibold flex items-center gap-1.5 disabled:opacity-50"
            >
              {diagBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Stethoscope className="w-3 h-3" />}
              {diag ? "Проверить заново" : "Запустить проверку"}
            </button>
          </div>
        </div>
        {!diag && !diagBusy && !diagErr && (
          <p className="text-[11px] text-slate-500">
            Проверит интернет и YouTube, модель Whisper, ffmpeg, yt-dlp, диск и кодировщик.
          </p>
        )}
        {diagErr && <div className="text-xs text-red-300">{diagErr}</div>}
        {diag && (
          <ul className="space-y-2">
            {diag.items.map((it) => (
              <li key={it.id} className="flex gap-2 text-xs">
                {ICON[it.status]}
                <div className="min-w-0">
                  <div className="text-slate-100">{it.title}</div>
                  {it.detail && <div className="text-[11px] text-slate-400 break-words">{it.detail}</div>}
                  {it.status !== "ok" && it.hint && <div className="text-[11px] text-amber-300">→ {it.hint}</div>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};
