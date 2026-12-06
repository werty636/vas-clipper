import React, { useEffect, useRef } from "react";
import { ChevronRight, Play, Sparkles, Wand2, Zap } from "lucide-react";
import banner from "../img/banner.png";

interface Props {
  version: string;
  ready: boolean;
  onStart: () => void;
}

export const WelcomeScreen: React.FC<Props> = ({ version, ready, onStart }) => {
  const startRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (ready) startRef.current?.focus({ preventScroll: true });
  }, [ready]);

  return (
    <main className="welcome">
      <svg className="welcome-waves" viewBox="0 0 1672 941" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="w1" x1="0" y1="1" x2="0.7" y2="0">
            <stop offset="0" stopColor="#fff" stopOpacity="0.34" />
            <stop offset="0.35" stopColor="#fff" stopOpacity="0.04" />
            <stop offset="1" stopColor="#fff" stopOpacity="0.16" />
          </linearGradient>
          <linearGradient id="w2" x1="1" y1="0" x2="0.2" y2="0.9">
            <stop offset="0" stopColor="#fff" stopOpacity="0.38" />
            <stop offset="0.5" stopColor="#fff" stopOpacity="0.07" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path className="wave" fill="url(#w1)" d="M0 0H590C520 105 440 200 300 238C165 272 80 305 0 405Z" />
        <path className="wave" fill="url(#w2)" d="M850 0H1380C1310 135 1235 245 1040 306C1130 190 1040 70 850 0Z" />
        <path className="wave" fill="url(#w1)" opacity="0.55" d="M0 630C130 485 300 470 470 448C260 520 120 640 40 941H0Z" />
        <path className="wave" fill="url(#w2)" d="M1672 338C1530 375 1470 440 1385 560C1295 680 1190 710 1080 718C1300 790 1520 640 1672 600Z" />
        <path className="wave" fill="url(#w1)" opacity="0.8" d="M1255 941C1380 840 1520 780 1672 772V941Z" />
      </svg>

      <section className="welcome-center">
        <h1 className="welcome-banner-wrap">
          <img src={banner} className="welcome-banner" alt="Vas Clipper" draggable={false} />
          <em className="welcome-version">v{version}</em>
        </h1>
        <p>Создавайте крутые клипы из ваших видео</p>
        <button ref={startRef} type="button" className="welcome-start" disabled={!ready} onClick={onStart}>
          <Play className="fill-current" />
          {ready ? "Начать работу" : "Запуск…"}
          <ChevronRight className="welcome-chevron" />
        </button>
        <ul className="welcome-features">
          <li><Zap /><span>Быстрый<br />монтаж</span></li>
          <li><Wand2 /><span>Эффекты<br />и залипайки</span></li>
          <li><Sparkles /><span>Караоке-<br />субтитры</span></li>
        </ul>
      </section>
      <footer className="welcome-footer">Vas Clipper&nbsp;&nbsp;v{version}</footer>
    </main>
  );
};
