import React, { useEffect, useMemo, useRef, useState } from "react";
import { api, nativePickVideo, nativeRevealFile } from "./api";
import { BatchReelsModal } from "./components/BatchReelsModal";
import { ClipEditorModal } from "./components/ClipEditorModal";
import { ClipsGrid } from "./components/ClipsGrid";
import { OnboardingModal } from "./components/OnboardingModal";
import { ProjectsView } from "./components/ProjectsView";
import { PublishModal } from "./components/PublishModal";
import { SendToBotModal } from "./components/SendToBotModal";
import { SettingsView } from "./components/SettingsView";
import { WelcomeScreen } from "./components/WelcomeScreen";
import { BrandMark } from "./components/BrandMark";
import { type NavTab, SidebarConfig } from "./components/SidebarConfig";
import { StreamersView } from "./components/StreamersView";
import { WebcamPickerModal } from "./components/WebcamPickerModal";
import { WysiwygPreview } from "./components/WysiwygPreview";
import type { AssetsInfo, AudioTrackInfo, Clip, HealthInfo, Preset, Project, QueuedJobSummary, StudioConfig } from "./types";

const FALLBACK_CONFIG: StudioConfig = {
  source_mode: "video",
  mode: "local",
  clip_len: 45,
  timecodes: "00:01:10-00:01:55\n00:03:00-00:03:45",
  ai_count: 5,
  hybrid: true,
  crop_mode: "blur",
  cam_top: true,
  cam_pct: 35,
  webcam_region: [0.69, 0.66, 0.3, 0.33],
  webcam_locked: false,
  separator: false,
  sep_color: "white",
  retention_preset: "",
  audio_stream_index: null,
  movie_autocrop: true,
  movie_split_mode: "parts",
  movie_part_len: 75,
  movie_start_min: 0,
  movie_start_part: 1,
  movie_part_badge: true,
  sub_style: "Караоке",
  sub_model: "small",
  sub_lang: null,
  sub_font: "Montserrat ExtraBold",
  sub_size: 96,
  sub_accent: "Жёлтый",
  sub_caps: true,
  sub_margin_v: 400,
  ai_subs_mode: "Выкл",
  glossary: "",
  banner_file: "",
  banner_mode: "loop",
  banner_y: 320,
  banner_scale: 60,
  banner_key_mode: "off",
  banner_duck: 0.2,
  hook_enabled: false,
  hook_text: "",
  hook_size: 64,
  hook_color: "#FFFFFF",
  hook_y: 220,
};

function mergeServerDefaults(current: StudioConfig, defaults: Partial<StudioConfig>): StudioConfig {
  const next: StudioConfig = { ...FALLBACK_CONFIG, ...defaults };
  (Object.keys(current) as (keyof StudioConfig)[]).forEach((key) => {
    if (JSON.stringify(current[key]) !== JSON.stringify(FALLBACK_CONFIG[key])) {
      (next as unknown as Record<string, unknown>)[key] = current[key];
    }
  });
  return next;
}

export default function App() {
  const [tab, setTab] = useState<NavTab>("studio");
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [assets, setAssets] = useState<AssetsInfo | null>(null);
  const [presets, setPresets] = useState<Preset[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [queuedJobs, setQueuedJobs] = useState<QueuedJobSummary[]>([]);

  const [source, setSource] = useState("");
  const [config, setConfig] = useState<StudioConfig>(FALLBACK_CONFIG);
  const [activeProject, setActiveProject] = useState<Project | null>(null);
  const [clips, setClips] = useState<Clip[]>([]);
  const [projectLogs, setProjectLogs] = useState<string[]>([]);
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const [errorMsg, setErrorMsg] = useState("");
  const [webcamLoading, setWebcamLoading] = useState(false);
  const [webcamStatus, setWebcamStatus] = useState("");
  const [webcamFrameUrl, setWebcamFrameUrl] = useState<string | null>(null);
  const [webcamPickerOpen, setWebcamPickerOpen] = useState(false);
  const [publishTarget, setPublishTarget] = useState<Clip | null>(null);
  const [publishNotice, setPublishNotice] = useState("");
  const [batchOpen, setBatchOpen] = useState(false);
  const [sendToBotOpen, setSendToBotOpen] = useState(false);
  const [selectedBatchIds, setSelectedBatchIds] = useState<string[]>([]);
  const [editorClipId, setEditorClipId] = useState<string | null>(null);
  const [testRendering, setTestRendering] = useState(false);
  const [testRenderError, setTestRenderError] = useState("");
  const [audioTracks, setAudioTracks] = useState<AudioTrackInfo[]>([]);
  const [audioTracksLoading, setAudioTracksLoading] = useState(false);
  const [sessionReady, setSessionReady] = useState(false);
  const [welcomeVisible, setWelcomeVisible] = useState(true);
  const initialBootPickedRef = useRef(false);
  const sourceRef = useRef(source);
  sourceRef.current = source;
  const startingRef = useRef(false);

  const refreshHealth = async (refreshHw = false) => {
    try {
      setHealth(await api.health(refreshHw));
    } catch {
      /* ignore transient boot polling */
    }
  };

  const refreshProjects = async (): Promise<Project[]> => {
    try {
      const res = await api.listProjects();
      setProjects(res.projects);
      if (res.queued_jobs) setQueuedJobs(res.queued_jobs);
      return res.projects;
    } catch {
      /* ignore */
      return [];
    }
  };

  useEffect(() => {
    if (activeProject?.id) {
      try {
        localStorage.setItem("bocut_active_project_id", activeProject.id);
      } catch {
        /* ignore storage restrictions */
      }
    }
  }, [activeProject?.id]);

  useEffect(() => {
    let alive = true;
    api.initSession().finally(() => {
      if (!alive) return;
      setSessionReady(true);
      refreshHealth();
      refreshProjects().then(async (list) => {
        if (!alive || initialBootPickedRef.current || list.length === 0) return;
        initialBootPickedRef.current = true;
        const activeStatuses = new Set(["running", "downloading", "transcribing", "scoring", "rendering"]);
        const savedId = (() => {
          try {
            return localStorage.getItem("bocut_active_project_id") || "";
          } catch {
            return "";
          }
        })();
        const target =
          list.find((p) => activeStatuses.has(p.status)) ||
          list.find((p) => p.status === "queued") ||
          (savedId ? list.find((p) => p.id === savedId) : undefined);
        if (target) {
          try {
            const detail = await api.getProject(target.id);
            setActiveProject(detail.project);
            setClips(detail.clips);
            setProjectLogs(detail.logs || []);
            if (detail.queued_jobs) setQueuedJobs(detail.queued_jobs);
            setSource(detail.project.source_url_or_path);
          } catch {
            /* ignore */
          }
        }
      });
      api.assets().then((a) => {
        setAssets(a);
        // Серверные значения по умолчанию применяются только к ещё не изменённым полям.
        setConfig((prev) => mergeServerDefaults(prev, a.default_config));
      }).catch(() => {});
      api.listPresets().then((r) => setPresets(r.presets)).catch(() => {});
    });
    return () => {
      alive = false;
    };
  }, []);

  // Polling каждые 1.2 с, пока проект или один из клипов в рендере (или есть очередь)
  const shouldPoll = useMemo(() => {
    if (queuedJobs.length > 0) return true;
    if (!activeProject) return false;
    if (activeProject.status === "queued" || activeProject.status === "running") return true;
    return clips.some((c) => c.status === "rendering");
  }, [activeProject, clips, queuedJobs.length]);

  // Следующий опрос стартует только после ответа на предыдущий; ответы
  // по уже закрытому проекту отбрасываются.
  const activeProjectId = activeProject?.id;
  useEffect(() => {
    if (!shouldPoll) return;
    let stopped = false;
    let timer = 0;
    const tick = async () => {
      try {
        if (activeProjectId) {
          const res = await api.getProject(activeProjectId);
          if (stopped) return;
          setActiveProject(res.project);
          setClips(res.clips);
          if (res.logs) setProjectLogs(res.logs);
          if (res.queued_jobs) setQueuedJobs(res.queued_jobs);
          const found = res.project.config?.webcam_region;
          if (res.project.config?.webcam_locked && found && res.project.source_url_or_path === sourceRef.current.trim()) {
            setConfig((prev) => (prev.webcam_locked ? prev : { ...prev, webcam_region: found, webcam_locked: true }));
          }
        } else {
          await refreshProjects();
        }
      } catch {
        /* временная ошибка опроса */
      }
      if (!stopped) timer = window.setTimeout(tick, 1200);
    };
    timer = window.setTimeout(tick, 1200);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [shouldPoll, activeProjectId]);

  const patchConfig = (patch: Partial<StudioConfig>) => {
    setConfig((prev) => {
      const next = { ...prev, ...patch };
      if (patch.source_mode === "movies") {
        if (next.crop_mode === "split") next.crop_mode = "blur";
        next.retention_preset = "";
        if (next.movie_autocrop === undefined) next.movie_autocrop = true;
      }
      return next;
    });
    if (patch.source_mode === "movies" && /^https?:\/\//i.test(source.trim())) {
      setSource("");
      setAudioTracks([]);
    }
  };

  useEffect(() => {
    const trimmed = source.trim();
    const isLocalFile = Boolean(trimmed) && !/^https?:\/\//i.test(trimmed);
    if (!isLocalFile || config.source_mode !== "movies") {
      if (!isLocalFile) setAudioTracks([]);
      return;
    }
    let cancelled = false;
    setAudioTracksLoading(true);
    api
      .probeAudioTracks(trimmed)
      .then((res) => {
        if (cancelled) return;
        setAudioTracks(res.tracks || []);
        setConfig((prev) => ({
          ...prev,
          audio_stream_index: prev.audio_stream_index ?? res.default_track ?? null,
        }));
      })
      .catch(() => {
        if (!cancelled) setAudioTracks([]);
      })
      .finally(() => {
        if (!cancelled) setAudioTracksLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [source, config.source_mode]);

  const refreshBanners = async () => {
    const res = await api.listBanners();
    setAssets((prev) => (prev ? { ...prev, banners: res.banners } : prev));
  };

  const handleUploadBanner = async (file: File) => {
    const res = await api.uploadBanner(file);
    setAssets((prev) => (prev ? { ...prev, banners: res.banners } : prev));
    if (res.uploaded?.name) {
      patchConfig({ banner_file: res.uploaded.name });
    }
  };

  const handleOpenBannersFolder = async () => {
    await api.openBannersFolder();
  };

  const updateSource = (nextSource: string) => {
    setSource(nextSource);
    setWebcamFrameUrl(null);
    setWebcamStatus("");
    if (config.webcam_locked || config.audio_stream_index != null) {
      patchConfig({ webcam_locked: false, audio_stream_index: null });
    }
  };

  const handlePickFile = async () => {
    const chosen = await nativePickVideo();
    if (chosen) {
      updateSource(chosen);
      setErrorMsg("");
    }
  };

  const updateSourceRef = useRef(updateSource);
  updateSourceRef.current = updateSource;

  // Без этого брошенный в окно файл открывается вместо интерфейса.
  // Полный путь присылает десктопная оболочка событием bocut:file-drop.
  useEffect(() => {
    let fallback = 0;
    const onDragOver = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes("Files")) e.preventDefault();
    };
    const onDrop = (e: DragEvent) => {
      if (!e.dataTransfer?.files.length) return;
      e.preventDefault();
      window.clearTimeout(fallback);
      fallback = window.setTimeout(() => {
        setErrorMsg("Не удалось получить путь к файлу. Нажмите «Выбрать файл».");
      }, 1500);
    };
    const onNativePath = (e: Event) => {
      const path = (e as CustomEvent<string>).detail;
      if (!path) return;
      window.clearTimeout(fallback);
      if (!/\.(mp4|mkv|mov|webm|avi|m4v|ts)$/i.test(path)) {
        setErrorMsg("Это не видеофайл. Поддерживаются MP4, MKV, MOV, WEBM, AVI.");
        return;
      }
      updateSourceRef.current(path);
      setErrorMsg("");
      setTab("studio");
    };
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("drop", onDrop);
    window.addEventListener("bocut:file-drop", onNativePath);
    return () => {
      window.clearTimeout(fallback);
      window.removeEventListener("dragover", onDragOver);
      window.removeEventListener("drop", onDrop);
      window.removeEventListener("bocut:file-drop", onNativePath);
    };
  }, []);

  const handleStartProject = async () => {
    setErrorMsg("");
    if (!source.trim()) {
      setErrorMsg("Укажите ссылку или выберите видеофайл.");
      return;
    }
    if (startingRef.current) return;
    startingRef.current = true;
    try {
      const res = await api.createProject(source.trim(), config);
      setActiveProject(res.project);
      setClips(res.clips);
      if (res.queued_jobs) setQueuedJobs(res.queued_jobs);
      setProjectLogs([]);
      setSelectedClipId(null);
      setSelectedBatchIds([]);
      setPreviewUrl(null);
      refreshProjects();
    } catch (e) {
      setErrorMsg((e as Error).message);
    } finally {
      startingRef.current = false;
    }
  };

  const selectedClip = useMemo(
    () => clips.find((c) => c.id === selectedClipId) || null,
    [clips, selectedClipId]
  );

  const handleCancelProject = async () => {
    if (!activeProject) return;
    try {
      const res = await api.cancelProject(activeProject.id);
      setActiveProject(res.project);
      if (res.queued_jobs) setQueuedJobs(res.queued_jobs);
      refreshProjects();
    } catch (e) {
      setErrorMsg((e as Error).message);
    }
  };

  const handlePrioritizeProject = async (projectId: string, forceNow: boolean) => {
    setErrorMsg("");
    try {
      const res = await api.prioritizeJob(projectId, forceNow);
      if (res.queued_jobs) setQueuedJobs(res.queued_jobs);
      if (forceNow || activeProject?.id === projectId) {
        try {
          const detail = await api.getProject(projectId);
          setActiveProject(detail.project);
          setClips(detail.clips);
          setProjectLogs(detail.logs || []);
          if (detail.queued_jobs) setQueuedJobs(detail.queued_jobs);
          setSource(detail.project.source_url_or_path);
        } catch {
          setActiveProject(res.project);
        }
        setSelectedClipId(null);
        setPreviewUrl(null);
        setTab("studio");
      }
      await refreshProjects();
    } catch (e) {
      setErrorMsg((e as Error).message);
    }
  };

  const handleClearQueue = async () => {
    setErrorMsg("");
    try {
      const res = await api.clearQueue();
      setProjects(res.projects);
      setQueuedJobs(res.queued_jobs || []);
      if (activeProject && res.cleared_ids.includes(activeProject.id)) {
        const detail = await api.getProject(activeProject.id);
        setActiveProject(detail.project);
      }
    } catch (e) {
      setErrorMsg((e as Error).message);
    }
  };

  const handleCancelQueuedJob = async (projectId: string) => {
    setErrorMsg("");
    try {
      const res = await api.cancelProject(projectId);
      if (res.queued_jobs) setQueuedJobs(res.queued_jobs);
      if (activeProject?.id === projectId) {
        setActiveProject(res.project);
      }
      await refreshProjects();
    } catch (e) {
      setErrorMsg((e as Error).message);
    }
  };

  const handleResumeProject = async (projectId: string, restart = false) => {
    setErrorMsg("");
    try {
      const res = await api.resumeJob(projectId, restart);
      setActiveProject(res.project);
      setSource(res.project.source_url_or_path);
      if (restart) {
        setClips([]);
        setProjectLogs([]);
        setSelectedClipId(null);
        setSelectedBatchIds([]);
        setPreviewUrl(null);
      } else {
        try {
          const detail = await api.getProject(projectId);
          setActiveProject(detail.project);
          setClips(detail.clips);
          setProjectLogs(detail.logs || []);
          if (detail.queued_jobs) setQueuedJobs(detail.queued_jobs);
        } catch {
          /* ignore */
        }
      }
      setTab("studio");
      void refreshProjects();
    } catch (e) {
      setErrorMsg((e as Error).message);
    }
  };

  const handleRenameProject = async (projectId: string, title: string) => {
    const res = await api.renameProject(projectId, title);
    if (activeProject?.id === projectId) {
      setActiveProject(res.project);
    }
    setProjects((prev) => prev.map((p) => (p.id === projectId ? { ...p, ...res.project } : p)));
  };

  const handleRerenderClip = async (clipId: string) => {
    try {
      const res = await api.rerenderClip(clipId, config);
      setClips((prev) => prev.map((c) => (c.id === clipId ? res.clip : c)));
      setPreviewUrl(null);
    } catch (e) {
      setErrorMsg((e as Error).message);
    }
  };

  const effectiveWebcamSource = source.trim() || activeProject?.source_url_or_path || "";
  const effectiveProjectId =
    activeProject && activeProject.source_url_or_path === effectiveWebcamSource
      ? activeProject.id
      : undefined;

  const handleAutoWebcam = async () => {
    if (!effectiveWebcamSource) {
      setWebcamStatus("Сначала укажите видеофайл или ссылку.");
      return;
    }
    setWebcamLoading(true);
    setWebcamStatus("Ищу вебку (OpenCV)…");
    try {
      const res = await api.autoDetectWebcam(effectiveWebcamSource, undefined, effectiveProjectId);
      if (res.frame_url) {
        setWebcamFrameUrl(`${res.frame_url}?t=${Date.now()}`);
      }
      if (res.found && res.bbox) {
        patchConfig({ webcam_region: res.bbox, webcam_locked: true });
        const srcTxt = res.source === "local" ? "локально (OpenCV)" : "Qwen-VL";
        setWebcamStatus(`Найдено (${srcTxt}): ${res.bbox.map((v) => v.toFixed(2)).join(", ")}`);
      } else {
        setWebcamStatus("Вебка не найдена автоматически — укажите её мышью на кадре.");
        if (res.frame_url) {
          setWebcamPickerOpen(true);
        }
      }
    } catch (e) {
      setWebcamStatus((e as Error).message);
    } finally {
      setWebcamLoading(false);
    }
  };

  const handleOpenWebcamPicker = () => {
    if (!effectiveWebcamSource) {
      setWebcamStatus("Сначала укажите видеофайл или ссылку.");
      return;
    }
    setWebcamPickerOpen(true);
  };

  const handleTestRender = async () => {
    setTestRendering(true);
    setTestRenderError("");
    try {
      const res = await api.testRender({
        clip_id: selectedClip?.id || null,
        source: selectedClip ? null : source.trim() || null,
        config,
      });
      if (res.webcam_region) {
        patchConfig({ webcam_region: res.webcam_region, webcam_locked: true });
      }
      setPreviewUrl(`${res.preview_url}?t=${Date.now()}`);
    } catch (e) {
      setTestRenderError((e as Error).message);
    } finally {
      setTestRendering(false);
    }
  };

  const handlePublishClip = (clip: Clip) => {
    setPublishNotice("");
    setPublishTarget(clip);
  };

  const toggleBatchSelect = (clipId: string) => {
    setSelectedBatchIds((prev) =>
      prev.includes(clipId) ? prev.filter((id) => id !== clipId) : [...prev, clipId]
    );
  };

  const selectUnpublishedBatch = () => {
    const ids = clips
      .filter(
        (c) =>
          c.status === "ready" &&
          !(c.published || []).some(
            (r) => (r.platforms || []).includes("instagram") && !r.error
          )
      )
      .map((c) => c.id);
    setSelectedBatchIds(ids);
  };

  const batchClips = useMemo(() => {
    const ready = clips.filter((c) => c.status === "ready");
    if (selectedBatchIds.length === 0) return ready;
    const picked = new Set(selectedBatchIds);
    return ready.filter((c) => picked.has(c.id));
  }, [clips, selectedBatchIds]);

  const refreshActiveProject = async () => {
    if (!activeProject) return;
    try {
      const res = await api.getProject(activeProject.id);
      setActiveProject(res.project);
      setClips(res.clips);
    } catch {
      /* ignore */
    }
  };

  const handleOpenProject = async (projectId: string) => {
    try {
      const res = await api.getProject(projectId);
      setActiveProject(res.project);
      setClips(res.clips);
      setProjectLogs(res.logs || []);
      setConfig({ ...FALLBACK_CONFIG, ...res.project.config });
      setSource(res.project.source_url_or_path);
      setSelectedClipId(res.clips.find((c) => c.status === "ready")?.id || null);
      setSelectedBatchIds([]);
      setPreviewUrl(null);
      setTab("studio");
    } catch (e) {
      setErrorMsg((e as Error).message);
    }
  };

  if (welcomeVisible) {
    return <WelcomeScreen version={health?.app_version || "3.1.0"} ready={sessionReady} onStart={() => setWelcomeVisible(false)} />;
  }

  return (
    <div className="app-shell">
      <header className="app-header">
        <BrandMark />
        <span>Vas Clipper</span>
        {health && (
          <span className="encoder-badge" title={health.hardware?.plan?.summary || health.encoder}>
            {health.encoder_badge || (health.nvenc ? "NVENC" : "CPU")}
          </span>
        )}
      </header>
      <div className="app-body">
      <SidebarConfig
        tab={tab}
        onTabChange={setTab}
        config={config}
        onChange={patchConfig}
        assets={assets}
        onRefreshBanners={refreshBanners}
        onUploadBanner={handleUploadBanner}
        onOpenBannersFolder={handleOpenBannersFolder}
        presets={presets}
        onSavePreset={async (name) => {
          const res = await api.savePreset(name, config);
          setPresets(res.presets);
        }}
        onApplyStyle={(style) => setConfig((c) => ({ ...c, ...style }))}
        onImportPresets={async (items) => {
          let n = 0;
          for (const it of items) {
            const res = await api.savePreset(it.name, { ...FALLBACK_CONFIG, ...it.config } as StudioConfig);
            setPresets(res.presets);
            n += 1;
          }
          return n;
        }}
        onDeletePreset={async (id) => {
          await api.deletePreset(id);
          setPresets((prev) => prev.filter((p) => p.id !== id));
        }}
        onAutoWebcam={handleAutoWebcam}
        onOpenWebcamPicker={handleOpenWebcamPicker}
        webcamFrameUrl={webcamFrameUrl}
        webcamLoading={webcamLoading}
        webcamStatus={webcamStatus}
        health={health}
      />

      {tab === "studio" && (
        <>
          <ClipsGrid
            source={source}
            onSourceChange={updateSource}
            onPickFile={handlePickFile}
            config={config}
            onConfigChange={patchConfig}
            presets={presets}
            onApplyStyle={(style) => setConfig((c) => ({ ...c, ...style }))}
            project={activeProject}
            clips={clips}
            logs={projectLogs}
            selectedClipId={selectedClipId}
            onSelectClip={(c) => {
              setSelectedClipId(c.id);
              setPreviewUrl(null);
            }}
            onStartProject={handleStartProject}
            onCancelProject={handleCancelProject}
            onResumeProject={(restart) => {
              if (activeProject) void handleResumeProject(activeProject.id, restart);
            }}
            onPrioritizeProject={handlePrioritizeProject}
            onClearQueue={handleClearQueue}
            onCancelQueuedJob={handleCancelQueuedJob}
            queuedJobs={queuedJobs}
            onRenameProject={async (title) => {
              if (activeProject) await handleRenameProject(activeProject.id, title);
            }}
            onRerenderClip={handleRerenderClip}
            onEditClip={(c) => {
              setSelectedClipId(c.id);
              setEditorClipId(c.id);
            }}
            onRevealClip={nativeRevealFile}
            onPublishClip={handlePublishClip}
            selectedBatchIds={selectedBatchIds}
            onToggleBatchSelect={toggleBatchSelect}
            onSelectUnpublishedBatch={selectUnpublishedBatch}
            onClearBatchSelect={() => setSelectedBatchIds([])}
            onOpenBatchReels={() => {
              setPublishNotice("");
              setBatchOpen(true);
            }}
            onOpenSendToBot={() => {
              setPublishNotice("");
              setSendToBotOpen(true);
            }}
            zernioOk={Boolean(health?.zernio_ok)}
            audioTracks={audioTracks}
            audioTracksLoading={audioTracksLoading}
            onYoutubeLoggedIn={() => {
              void refreshHealth(false);
            }}
            errorMsg={errorMsg}
          />
          <WysiwygPreview
            config={config}
            onChange={patchConfig}
            selectedClip={selectedClip}
            previewUrl={previewUrl}
            assets={assets}
            onTestRender={handleTestRender}
            testRendering={testRendering}
            testRenderError={testRenderError}
            canTestRender={Boolean(selectedClip || source.trim())}
          />
        </>
      )}

      {tab === "projects" && (
        <ProjectsView
          projects={projects}
          onRefresh={refreshProjects}
          onOpenProject={handleOpenProject}
          onRenameProject={handleRenameProject}
          onResumeProject={(id) => handleResumeProject(id, false)}
          onPrioritizeProject={handlePrioritizeProject}
          onCancelProject={handleCancelQueuedJob}
          onDeleteProject={async (id) => {
            try {
              await api.deleteProject(id);
              if (activeProject?.id === id) {
                setActiveProject(null);
                setClips([]);
              }
            } catch (e) {
              window.alert(`Не удалось удалить проект: ${(e as Error).message}`);
            }
            void refreshProjects();
          }}
        />
      )}

      {tab === "streamers" && (
        <StreamersView
          presets={presets}
          assets={assets}
          currentConfig={config}
          onProjectQueued={(proj) => {
            void refreshProjects();
            setActiveProject(proj);
            setClips([]);
            setProjectLogs([]);
            setSelectedClipId(null);
            setTab("studio");
          }}
        />
      )}

      {tab === "settings" && (
        <SettingsView health={health} onHealthRefresh={refreshHealth} />
      )}

      <WebcamPickerModal
        open={webcamPickerOpen}
        source={effectiveWebcamSource}
        projectId={effectiveProjectId}
        initialRegion={config.webcam_region}
        initialFrameUrl={webcamFrameUrl}
        onClose={() => setWebcamPickerOpen(false)}
        onYoutubeLoggedIn={() => {
          void refreshHealth(false);
        }}
        onApply={(region, frameUrl) => {
          patchConfig({ webcam_region: region, webcam_locked: true });
          if (frameUrl) setWebcamFrameUrl(frameUrl);
          setWebcamStatus(`Вебка выбрана вручную: ${region.map((v) => v.toFixed(2)).join(", ")}`);
          setWebcamPickerOpen(false);
        }}
      />

      <PublishModal
        clip={publishTarget}
        onClose={() => setPublishTarget(null)}
        onOpenSettings={() => setTab("settings")}
        onPublished={(updatedClip, summary) => {
          if (updatedClip) {
            setClips((prev) => prev.map((c) => (c.id === updatedClip.id ? updatedClip : c)));
          }
          setPublishNotice(summary);
          setPublishTarget(null);
        }}
      />

      <BatchReelsModal
        open={batchOpen}
        clips={batchClips}
        onClose={() => setBatchOpen(false)}
        onOpenSettings={() => {
          setBatchOpen(false);
          setTab("settings");
        }}
        onUpdated={(summary) => {
          void refreshActiveProject();
          if (summary) setPublishNotice(summary);
        }}
      />

      <SendToBotModal
        open={sendToBotOpen}
        project={activeProject}
        clips={clips}
        initialSelectedIds={selectedBatchIds}
        onClose={() => setSendToBotOpen(false)}
        onOpenSettings={() => {
          setSendToBotOpen(false);
          setTab("settings");
        }}
        onCompleted={(summary) => {
          setPublishNotice(summary);
        }}
      />

      <ClipEditorModal
        clipId={editorClipId}
        globalConfig={config}
        onClose={() => setEditorClipId(null)}
        onSaved={(updatedClip, rerendering) => {
          setClips((prev) => prev.map((c) => (c.id === updatedClip.id ? updatedClip : c)));
          setSelectedClipId(updatedClip.id);
          if (rerendering) {
            setPreviewUrl(null);
          }
        }}
      />

      <OnboardingModal
        open={Boolean(health?.needs_onboarding)}
        health={health}
        onCompleted={async () => {
          await refreshHealth(false);
          api.assets().then((a) => setAssets(a)).catch(() => {});
        }}
      />

      {publishNotice && (
        <div className="fixed bottom-4 right-4 z-40 px-4 py-2.5 rounded-xl bg-emerald-950/90 border border-emerald-500/50 text-xs text-emerald-200 shadow-2xl flex items-center gap-3">
          <span>{publishNotice}</span>
          <button
            type="button"
            onClick={() => setPublishNotice("")}
            className="text-emerald-300/70 hover:text-white"
          >
            ✕
          </button>
        </div>
      )}
      </div>
    </div>
  );
}
