import React from 'react';
import { Logo } from './Logo';

export function LoadingScreen() {
  return (
    <main
      role="status"
      aria-live="polite"
      aria-label="Carregando MegaStream"
      className="ms-loading-screen"
    >
      <style>{`
        .ms-loading-screen {
          position: fixed;
          inset: 0;
          z-index: 99999;
          display: grid;
          place-items: center;
          overflow: hidden;
          background:
            radial-gradient(ellipse at 50% 42%, rgba(15, 91, 190, .20), transparent 42%),
            radial-gradient(ellipse at 50% 100%, rgba(0, 212, 255, .08), transparent 48%),
            #050814;
          color: #f8fafc;
        }
        .ms-loading-screen::before,
        .ms-loading-screen::after {
          content: "";
          position: absolute;
          width: min(76vw, 560px);
          aspect-ratio: 1;
          border: 1px solid rgba(56, 189, 248, .10);
          border-radius: 50%;
          animation: ms-loading-orbit 8s linear infinite;
          pointer-events: none;
        }
        .ms-loading-screen::after {
          width: min(58vw, 420px);
          border-color: rgba(29, 99, 255, .13);
          animation-direction: reverse;
          animation-duration: 12s;
        }
        .ms-loading-content {
          position: relative;
          z-index: 1;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 22px;
          padding: 24px;
          animation: ms-loading-enter .8s ease-out both;
        }
        .ms-loading-logo {
          transform: scale(1.65);
          filter: drop-shadow(0 0 24px rgba(0, 168, 255, .42));
          animation: ms-loading-pulse 2.2s ease-in-out infinite;
        }
        .ms-loading-caption {
          margin: 18px 0 0;
          color: #94a3b8;
          font-size: 11px;
          font-weight: 700;
          letter-spacing: .32em;
          text-transform: uppercase;
        }
        .ms-loading-track {
          width: 156px;
          height: 3px;
          overflow: hidden;
          border-radius: 999px;
          background: rgba(148, 163, 184, .16);
        }
        .ms-loading-track span {
          display: block;
          width: 42%;
          height: 100%;
          border-radius: inherit;
          background: linear-gradient(90deg, #1d63ff, #00d4ff);
          box-shadow: 0 0 14px rgba(0, 212, 255, .8);
          animation: ms-loading-progress 1.35s ease-in-out infinite;
        }
        .ms-loading-note {
          color: rgba(148, 163, 184, .65);
          font-size: 10px;
          letter-spacing: .16em;
        }
        @keyframes ms-loading-enter {
          from { opacity: 0; transform: translateY(12px) scale(.97); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes ms-loading-pulse {
          0%, 100% { transform: scale(1.65); }
          50% { transform: scale(1.72); }
        }
        @keyframes ms-loading-progress {
          0% { transform: translateX(-110%); }
          100% { transform: translateX(250%); }
        }
        @keyframes ms-loading-orbit {
          from { transform: rotate(0deg) scale(.96); }
          to { transform: rotate(360deg) scale(1.04); }
        }
        @media (prefers-reduced-motion: reduce) {
          .ms-loading-screen::before,
          .ms-loading-screen::after,
          .ms-loading-content,
          .ms-loading-logo,
          .ms-loading-track span { animation: none !important; }
        }
      `}</style>
      <div className="ms-loading-content">
        <div className="ms-loading-logo">
          <Logo />
        </div>
        <p className="ms-loading-caption">Sua próxima experiência começa aqui</p>
        <div className="ms-loading-track" aria-hidden="true">
          <span />
        </div>
        <span className="ms-loading-note">PREPARANDO SUA EXPERIÊNCIA</span>
      </div>
    </main>
  );
}
