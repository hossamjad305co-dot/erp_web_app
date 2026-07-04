'use client';

import React, { useEffect, useState } from 'react';
import { useTranslation } from './rtl-provider';

interface LoadingOverlayProps {
  isVisible: boolean;
  variant?: 'fullscreen' | 'content';
}

const LOGO_PATHS = [
  "M6264 10045 c-48 -132 -104 -244 -177 -353 l-54 -81 45 -53 c60 -70 115 -156 159 -247 l35 -73 38 80 c43 91 106 187 163 249 l39 43 -55 82 c-63 95 -117 198 -158 301 -22 57 -29 68 -35 52z",
  "M5735 9673 c-524 -44 -1073 -273 -1530 -638 -131 -104 -381 -354 -482 -482 -400 -504 -634 -1059 -708 -1679 -20 -163 -23 -512 -6 -679 28 -269 102 -582 196 -821 107 -271 286 -580 470 -809 114 -142 299 -330 450 -457 431 -362 987 -615 1490 -677 125 -16 288 -21 305 -11 12 8 9 10 -11 10 -14 0 -97 18 -185 39 -855 211 -1566 684 -2016 1341 -206 301 -363 645 -448 980 -114 449 -115 958 -3 1425 140 584 448 1127 875 1541 436 423 977 713 1631 874 88 22 163 42 165 45 6 5 -124 4 -193 -2z",
  "M6620 9668 c0 -5 8 -8 18 -8 10 0 81 -16 159 -35 853 -209 1565 -685 2012 -1345 468 -692 647 -1466 520 -2260 -113 -713 -534 -1424 -1120 -1890 -416 -332 -942 -573 -1494 -685 l-110 -22 60 -7 c193 -23 622 63 922 185 421 171 744 388 1063 715 168 172 242 265 379 469 277 416 443 880 501 1405 17 147 14 517 -4 680 -64 572 -284 1115 -648 1605 -140 189 -413 465 -598 605 -490 371 -1036 578 -1563 592 -53 2 -97 0 -97 -4z",
  "M5705 9290 c-138 -12 -334 -53 -476 -100 -623 -209 -1148 -661 -1489 -1283 -23 -43 -40 -80 -38 -83 3 -2 26 31 52 75 61 103 203 293 307 411 438 493 1154 864 1843 956 122 16 145 24 69 24 -27 0 -77 2 -109 4 -32 2 -104 1 -159 -4z",
  "M6605 9290 c-101 -6 -113 -2 110 -37 670 -103 1372 -486 1795 -978 100 -117 217 -275 277 -374 26 -44 49 -78 51 -77 10 11 -122 236 -226 385 -476 686 -1287 1122 -2007 1081z",
  "M6223 8437 c-28 -40 -102 -133 -163 -207 -364 -437 -457 -580 -535 -813 -18 -56 -38 -136 -44 -177 l-11 -75 44 -87 44 -88 7 37 c12 66 66 216 107 298 84 166 182 302 437 607 l164 196 57 -71 c32 -40 113 -137 180 -217 264 -314 425 -589 464 -792 6 -32 14 -58 18 -58 5 0 8 5 8 10 0 6 16 45 36 87 l37 77 -11 76 c-25 173 -111 372 -245 567 -39 58 -154 205 -255 326 -100 122 -207 256 -236 299 l-53 77 -50 -72z",
  "M4414 7654 c16 -43 17 -215 2 -351 -31 -274 -16 -496 45 -658 17 -47 25 -55 57 -66 20 -6 76 -31 125 -55 48 -25 87 -43 87 -41 0 1 -13 41 -29 87 -58 168 -66 229 -66 522 1 147 3 270 6 273 10 10 262 -85 384 -144 179 -88 309 -187 451 -344 52 -58 52 -56 2 76 -83 216 -284 413 -557 544 -86 41 -393 149 -480 168 -30 6 -33 5 -27 -11z",
  "M7955 7621 c-336 -107 -502 -193 -657 -339 -122 -115 -194 -223 -248 -370 l-29 -80 117 117 c150 149 278 235 472 316 81 33 292 106 297 102 2 -2 4 -120 5 -263 2 -286 -10 -375 -71 -544 l-29 -78 82 38 c44 21 102 47 128 58 44 19 48 23 67 86 57 185 71 392 41 616 -15 120 -19 261 -7 338 6 40 5 52 -5 51 -7 0 -80 -22 -163 -48z",
  "M6253 7638 c-11 -24 -102 -147 -325 -438 -277 -363 -403 -597 -481 -890 -29 -108 -30 -126 -31 -305 0 -174 2 -198 26 -286 36 -134 78 -230 147 -336 111 -171 267 -312 449 -407 96 -49 222 -100 222 -90 0 4 -29 37 -65 75 -264 280 -412 638 -416 1004 l-1 110 -14 -55 c-54 -221 -27 -493 74 -730 l41 -95 -59 63 c-91 98 -172 271 -199 426 -16 87 -13 270 4 372 34 194 144 451 290 679 75 117 344 484 356 485 7 0 275 -358 336 -450 120 -183 197 -336 256 -511 54 -157 71 -256 71 -399 0 -212 -44 -365 -155 -529 -50 -75 -109 -145 -109 -129 0 3 15 38 34 79 62 134 106 341 106 494 0 74 -26 250 -40 273 -8 13 -9 7 -5 -25 8 -55 -11 -258 -35 -358 -58 -248 -179 -479 -354 -674 -33 -36 -69 -76 -80 -89 l-20 -22 58 20 c369 127 665 438 761 800 80 301 42 597 -119 935 -79 166 -174 315 -340 533 -72 96 -171 226 -219 290 -49 65 -100 136 -114 160 -28 48 -36 51 -50 20z",
  "M3416 6626 c18 -57 271 -554 329 -646 222 -352 477 -618 783 -818 255 -167 503 -266 792 -316 189 -33 500 -31 660 5 l55 13 -65 14 c-255 53 -516 143 -765 261 -507 241 -918 599 -1280 1116 l-77 110 59 3 c32 2 107 -2 167 -8 390 -43 688 -170 907 -389 97 -98 156 -181 254 -361 117 -214 193 -314 319 -416 104 -85 105 -85 44 -13 -114 136 -167 229 -263 464 -65 161 -113 252 -191 362 -185 259 -501 456 -869 541 -140 33 -292 51 -510 62 -110 5 -235 16 -278 24 -77 13 -77 13 -71 -8z",
  "M9055 6634 c-38 -7 -160 -18 -270 -24 -318 -17 -477 -42 -674 -106 -325 -106 -569 -284 -739 -538 -68 -101 -98 -162 -168 -333 -87 -216 -139 -306 -263 -452 -61 -73 -55 -71 45 10 125 101 202 201 319 414 100 181 150 255 234 346 196 212 517 358 889 405 119 14 262 19 262 8 0 -12 -174 -255 -258 -360 -118 -147 -354 -388 -482 -491 -348 -281 -842 -516 -1296 -617 -158 -35 -158 -35 -19 -57 104 -17 445 -17 550 -1 192 31 446 112 608 194 208 104 425 265 612 453 198 198 348 401 485 655 74 138 251 511 242 509 -4 -1 -38 -8 -77 -15z",
  "M4350 5123 c-8 -3 -94 -36 -190 -73 -96 -37 -197 -73 -225 -80 -27 -7 -54 -16 -58 -20 -12 -11 198 -142 344 -214 465 -231 1003 -269 1487 -107 87 29 325 131 320 137 -2 1 -53 -6 -113 -17 -147 -26 -439 -36 -583 -19 -201 23 -434 94 -617 188 -49 26 -145 84 -213 129 -68 46 -126 83 -130 82 -4 0 -14 -3 -22 -6z",
  "M8095 5084 c-116 -88 -292 -185 -450 -247 -109 -42 -309 -93 -425 -107 -180 -22 -470 -8 -648 30 -29 7 -55 10 -58 7 -7 -7 244 -113 347 -146 546 -173 1123 -98 1639 212 100 60 155 99 158 111 2 5 -41 23 -95 41 -54 18 -162 58 -241 89 -78 31 -148 56 -155 56 -7 0 -39 -21 -72 -46z",
  "M8300 4489 c-106 -88 -253 -188 -392 -268 -330 -190 -833 -355 -1218 -400 -165 -20 -176 -25 -75 -31 112 -8 344 5 447 25 453 86 874 310 1248 664 47 44 83 80 80 80 -3 0 -43 -32 -90 -70z",
  "M4236 4478 c402 -376 850 -603 1327 -672 115 -17 447 -22 447 -7 0 4 -36 11 -81 15 -241 20 -623 117 -924 233 -250 97 -583 290 -762 442 -39 34 -75 61 -78 61 -4 0 28 -33 71 -72z",
  "M6233 3857 c-44 -92 -96 -172 -160 -250 l-40 -48 65 -97 c55 -81 136 -236 167 -317 l7 -20 9 20 c55 131 78 179 119 249 26 44 62 98 79 120 17 21 31 42 31 46 0 3 -11 17 -25 30 -53 50 -184 265 -207 339 -2 8 -23 -25 -45 -72z"
];

const LOGO_ELEMENTS = LOGO_PATHS.map((d, index) => {
  let delay = 0.05;
  let duration = 0.5;

  if (index === 9) { delay = 0.05; duration = 0.5; }
  else if (index === 10) { delay = 0.1; duration = 0.5; }
  else if (index === 1) { delay = 0.15; duration = 0.6; }
  else if (index === 2) { delay = 0.2; duration = 0.6; }
  
  else if (index === 5) { delay = 0.7; duration = 0.5; }
  else if (index === 0) { delay = 0.85; duration = 0.3; }
  else if (index === 8) { delay = 0.95; duration = 0.5; }
  
  else if (index === 6) { delay = 1.1; duration = 0.3; }
  else if (index === 7) { delay = 1.2; duration = 0.3; }
  else if (index === 11) { delay = 1.3; duration = 0.3; }
  else if (index === 12) { delay = 1.4; duration = 0.3; }
  else if (index === 13) { delay = 1.5; duration = 0.3; }
  else if (index === 14) { delay = 1.6; duration = 0.3; }
  else if (index === 15) { delay = 1.7; duration = 0.3; }

  else if (index === 3) { delay = 1.85; duration = 0.3; }
  else if (index === 4) { delay = 1.95; duration = 0.3; }

  return { d, delay, duration };
});

export default function LoadingOverlay({ isVisible, variant = 'fullscreen' }: LoadingOverlayProps) {
  const { locale } = useTranslation();
  const [showSlowText, setShowSlowText] = useState(false);
  const isFullscreen = variant === 'fullscreen';

  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (isVisible && isFullscreen) {
      setShowSlowText(false);
      timer = setTimeout(() => {
        setShowSlowText(true);
      }, 2500);
    } else {
      setShowSlowText(false);
    }
    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [isVisible, isFullscreen]);

  if (!isVisible) return null;

  // Fully bound to active CSS variables for dynamic settings sync (light/dark transitions)
  const overlayBg = isFullscreen 
    ? "bg-[var(--bg-base)]" 
    : "bg-[var(--bg-surface)] border border-[var(--border-base)] rounded-xl shadow-lg";

  // Lock height of content mode loader using vh calculations to stop page layout scroll jitter
  const containerClasses = isFullscreen
    ? "fixed inset-0 z-[99999] w-full h-full flex flex-col items-center justify-center transition-opacity duration-300"
    : "relative w-full min-h-[calc(100vh-180px)] h-full flex flex-col items-center justify-center p-6 transition-opacity duration-300";

  return (
    <div
      className={`${containerClasses} ${overlayBg} select-none overflow-hidden`}
      style={{ willChange: 'opacity' }}
    >
      <style>{`
        @keyframes drawStroke {
          0% {
            stroke-dashoffset: 3000;
          }
          100% {
            stroke-dashoffset: 0;
          }
        }

        @keyframes fadeInFill {
          0% {
            opacity: 0;
          }
          100% {
            opacity: 1;
          }
        }

        @keyframes logoFadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }

        @keyframes subtlePulse {
          0%, 100% { opacity: 0.15; }
          50% { opacity: 0.32; }
        }

        @keyframes metallicSweep {
          0% {
            transform: translate3d(-150%, 0, 0);
          }
          100% {
            transform: translate3d(150%, 0, 0);
          }
        }

        @keyframes growProgress {
          0% {
            transform: scaleX(0);
          }
          100% {
            transform: scaleX(1);
          }
        }

        .logo-stroke-path {
          stroke-dasharray: 3000;
          stroke-dashoffset: 3000;
        }

        .animate-draw-stroke {
          animation: drawStroke 1.5s cubic-bezier(0.25, 1, 0.5, 1) forwards;
        }

        .animate-fade-fill {
          animation: fadeInFill 0.8s cubic-bezier(0.25, 1, 0.5, 1) forwards;
        }

        .animate-logo-container {
          animation: logoFadeIn 0.3s ease-out forwards;
          transform: translateZ(0); /* Enable compositing layer */
        }

        .animate-subtle-pulse {
          animation: subtlePulse 4s ease-in-out infinite;
        }

        .animate-sweep {
          animation: metallicSweep 4s cubic-bezier(0.4, 0, 0.2, 1) infinite;
          animation-delay: 2.4s;
          transform-origin: center;
        }
      `}</style>

      {/* Centered logo container - Responsive premium sizes (70% fullscreen, 55% content) */}
      <div 
        className={`flex items-center justify-center relative animate-logo-container ${
          isFullscreen 
            ? 'h-[clamp(450px,70vh,900px)] w-[clamp(450px,70vh,900px)]' 
            : 'h-[clamp(300px,55vh,500px)] w-[clamp(300px,55vh,500px)]'
        }`}
        style={{ willChange: 'opacity' }}
      >
        {/* Soft Ambient Glow - opacity changes only to avoid layout shifting */}
        <div
          className="absolute rounded-full bg-[var(--color-primary)] opacity-10 blur-3xl pointer-events-none z-0 animate-subtle-pulse inset-12"
          style={{ mixBlendMode: 'plus-lighter' }}
        />

        {/* SVG Vector Logo with primary/secondary theme gradient fills */}
        <svg
          version="1.0"
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 1254 1254"
          preserveAspectRatio="xMidYMid meet"
          className="w-full h-full select-none pointer-events-none relative z-10"
        >
          <defs>
            {/* Dynamic primary theme color gradient */}
            <linearGradient id="themeLoaderGradient" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="var(--color-secondary, #f59e0b)" />
              <stop offset="50%" stopColor="var(--color-secondary, #f59e0b)" />
              <stop offset="100%" stopColor="var(--color-primary, #14b8a6)" />
            </linearGradient>

            {/* Premium drop shadow filter using brand primary variables */}
            <filter id="premiumThemeGlow" x="-20%" y="-20%" width="140%" height="140%">
              <feDropShadow dx="0" dy="0" stdDeviation="15" floodColor="var(--color-primary, #14b8a6)" floodOpacity="0.4" />
            </filter>

            {/* Shimmer light sweep gradient */}
            <linearGradient id="sweepGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="rgba(255,255,255,0)" />
              <stop offset="45%" stopColor="rgba(255,255,255,0)" />
              <stop offset="50%" stopColor="rgba(255,255,255,0.4)" />
              <stop offset="55%" stopColor="rgba(255,255,255,0)" />
              <stop offset="100%" stopColor="rgba(255,255,255,0)" />
            </linearGradient>

            <clipPath id="logoClip">
              <g transform="translate(0,1254) scale(0.1,-0.1)">
                {LOGO_PATHS.map((pathStr, index) => (
                  <path key={`clip-path-${index}`} d={pathStr} />
                ))}
              </g>
            </clipPath>
          </defs>

          {/* Outlines drawn progressively one by one */}
          <g transform="translate(0,1254) scale(0.1,-0.1)">
            {LOGO_ELEMENTS.map((elem, index) => (
              <path
                key={`stroke-${index}`}
                d={elem.d}
                fill="none"
                stroke="url(#themeLoaderGradient)"
                strokeWidth="15"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="logo-stroke-path animate-draw-stroke"
                style={{
                  animationDelay: `${elem.delay}s`,
                  animationDuration: `${elem.duration}s`,
                  willChange: 'stroke-dashoffset',
                }}
              />
            ))}
          </g>

          {/* Solid fill reveals once the lines finish drawing */}
          <g transform="translate(0,1254) scale(0.1,-0.1)" filter="url(#premiumThemeGlow)">
            {LOGO_ELEMENTS.map((elem, index) => (
              <path
                key={`fill-${index}`}
                d={elem.d}
                fill="url(#themeLoaderGradient)"
                stroke="none"
                className="animate-fade-fill"
                style={{
                  animationDelay: '1.9s',
                  willChange: 'opacity',
                }}
              />
            ))}
          </g>

          {/* Slanted metallic sweep shimmer clip-path */}
          <g clipPath="url(#logoClip)">
            <rect
              x="0"
              y="0"
              width="100%"
              height="100%"
              fill="url(#sweepGrad)"
              className="animate-sweep"
              style={{
                willChange: 'transform',
              }}
            />
          </g>
        </svg>
      </div>

      {/* Warning message (strictly static opacity transition) */}
      {isFullscreen && showSlowText && (
        <div className="absolute bottom-12 h-6 flex items-center justify-center z-20">
          <span 
            className="text-xs font-semibold tracking-wider text-[var(--text-muted)] uppercase animate-pulse"
          >
            {locale === 'ar' ? 'جاري تحميل البيانات... الرجاء الانتظار' : 'Loading data... Please wait'}
          </span>
        </div>
      )}

      {/* Premium progress bar at the bottom, bound to var(--color-primary) theme settings */}
      {isFullscreen && (
        <div className="absolute bottom-0 left-0 right-0 h-1 bg-[var(--border-base)] overflow-hidden">
          <div 
            className="h-full bg-[var(--color-primary)]"
            style={{
              animation: 'growProgress 2.2s cubic-bezier(0.25, 1, 0.5, 1) forwards',
              transformOrigin: 'left',
              willChange: 'transform',
            }}
          />
        </div>
      )}
    </div>
  );
}
