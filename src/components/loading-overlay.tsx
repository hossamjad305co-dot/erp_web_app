'use client';

import React, { useEffect, useState, useRef } from 'react';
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

// Helper to parse numerical coordinates from vector paths to track the drawing tip in Javascript
function parsePathPoints(d: string): {x: number, y: number}[] {
  const points: {x: number, y: number}[] = [];
  const matches = d.match(/[-+]?[0-9]*\.?[0-9]+/g);
  if (matches) {
    for (let i = 0; i < matches.length - 1; i += 2) {
      const px = parseFloat(matches[i]);
      const py = parseFloat(matches[i+1]);
      const svgX = px * 0.1;
      const svgY = 1254 - (py * 0.1);
      if (!isNaN(svgX) && !isNaN(svgY) && svgX >= 0 && svgX <= 1254 && svgY >= 0 && svgY <= 1254) {
        points.push({ x: svgX, y: svgY });
      }
    }
  }
  return points;
}

interface LogoPathConfig {
  d: string;
  delay: number;
  duration: number;
  points: {x: number, y: number}[];
}

// Pre-calculate path delays and drawing vertices
const LOGO_ELEMENTS: LogoPathConfig[] = LOGO_PATHS.map((d, index) => {
  let delay = 0.2;
  let duration = 0.8;

  // Timed write-on sequence: Curved Arcs -> Chart Bars -> Arabic letters -> Ornaments
  if (index === 9) { delay = 0.2; duration = 0.8; }
  else if (index === 10) { delay = 0.3; duration = 0.8; }
  else if (index === 1) { delay = 0.4; duration = 0.9; }
  else if (index === 2) { delay = 0.5; duration = 0.9; }
  
  else if (index === 5) { delay = 1.2; duration = 0.8; }
  else if (index === 0) { delay = 1.5; duration = 0.4; }
  else if (index === 8) { delay = 1.7; duration = 0.8; }
  
  else if (index === 6) { delay = 1.9; duration = 0.5; }
  else if (index === 7) { delay = 2.0; duration = 0.5; }
  else if (index === 11) { delay = 2.2; duration = 0.4; }
  else if (index === 12) { delay = 2.3; duration = 0.4; }
  else if (index === 13) { delay = 2.4; duration = 0.4; }
  else if (index === 14) { delay = 2.5; duration = 0.4; }
  else if (index === 15) { delay = 2.6; duration = 0.4; }

  else if (index === 3) { delay = 2.8; duration = 0.5; }
  else if (index === 4) { delay = 2.9; duration = 0.5; }

  return {
    d,
    delay,
    duration,
    points: parsePathPoints(d)
  };
});

class LightStreak {
  x: number = 0;
  y: number = 0;
  length: number = 0;
  speed: number = 0;
  color: string = '';
  width: number = 0;
  angle: number = 0;
  canvasWidth: number;
  canvasHeight: number;

  constructor(w: number, h: number) {
    this.canvasWidth = w;
    this.canvasHeight = h;
    this.reset();
    this.x = Math.random() * w;
  }

  reset() {
    this.x = -350;
    this.y = Math.random() * this.canvasHeight;
    this.length = 250 + Math.random() * 400;
    this.speed = 4 + Math.random() * 8;
    this.width = 1.0 + Math.random() * 2.0;
    this.angle = (Math.random() - 0.5) * 0.1;
    const goldHue = 36 + Math.random() * 12;
    this.color = `hsla(${goldHue}, 80%, 55%, ${0.03 + Math.random() * 0.08})`;
  }

  update() {
    this.x += this.speed;
    this.y += Math.sin(this.angle) * this.speed;
    if (this.x - this.length > this.canvasWidth) {
      this.reset();
    }
  }

  draw(ctx: CanvasRenderingContext2D) {
    ctx.save();
    ctx.beginPath();
    const grad = ctx.createLinearGradient(this.x - this.length, this.y, this.x, this.y);
    grad.addColorStop(0, 'rgba(212, 175, 55, 0)');
    grad.addColorStop(0.8, this.color);
    grad.addColorStop(1, 'rgba(255, 235, 170, 0.4)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = this.width;
    ctx.moveTo(this.x - this.length, this.y);
    ctx.lineTo(this.x, this.y);
    ctx.stroke();
    ctx.restore();
  }
}

class BackgroundParticle {
  x: number = 0;
  y: number = 0;
  vx: number = 0;
  vy: number = 0;
  size: number = 0;
  color: string = '';
  alpha: number = 0;
  targetX: number;
  targetY: number;
  converged: boolean = false;
  angle: number = 0;
  radius: number = 0;
  orbitSpeed: number = 0;
  time: number = 0;
  history: {x: number, y: number}[] = [];

  constructor(w: number, h: number, tx: number, ty: number) {
    this.targetX = tx;
    this.targetY = ty;
    this.reset(w, h);
  }

  reset(w: number, h: number) {
    const spawnAngle = Math.random() * Math.PI * 2;
    const distance = 300 + Math.random() * Math.min(w, h);
    this.x = this.targetX + Math.cos(spawnAngle) * distance;
    this.y = this.targetY + Math.sin(spawnAngle) * distance;
    this.vx = 0;
    this.vy = 0;
    this.size = 0.8 + Math.random() * 1.8;
    this.alpha = 0.12 + Math.random() * 0.55;
    this.converged = false;
    this.angle = spawnAngle;
    this.radius = 180 + Math.random() * 240; 
    this.orbitSpeed = (0.005 + Math.random() * 0.012) * (Math.random() > 0.5 ? 1 : -1);
    this.time = Math.random() * 100;
    this.history = [];
    const goldHue = 38 + Math.random() * 10;
    this.color = `hsla(${goldHue}, 90%, 55%, `;
  }

  update(w: number, h: number, timeElapsed: number) {
    this.history.push({ x: this.x, y: this.y });
    if (this.history.length > 5) {
      this.history.shift();
    }

    this.time += 0.01;

    if (!this.converged && timeElapsed < 2.2) {
      const dx = this.targetX - this.x;
      const dy = this.targetY - this.y;
      const dist = Math.hypot(dx, dy);
      
      const force = 0.14 + (2.2 - timeElapsed) * 0.06;
      this.vx += (dx / dist) * force;
      this.vy += (dy / dist) * force;
      
      this.vx *= 0.88;
      this.vy *= 0.88;
      
      this.x += this.vx;
      this.y += this.vy;

      if (dist < this.radius + 20) {
        this.converged = true;
        this.angle = Math.atan2(this.y - this.targetY, this.x - this.targetX);
      }
    } else {
      this.angle += this.orbitSpeed;
      const currentRadius = this.radius + Math.sin(this.time * 0.4) * 25;
      
      const targetOrbitX = this.targetX + Math.cos(this.angle) * currentRadius;
      const targetOrbitY = this.targetY + Math.sin(this.angle) * currentRadius;

      this.x += (targetOrbitX - this.x) * 0.03;
      this.y += (targetOrbitY - this.y) * 0.03;

      this.alpha = 0.15 + Math.abs(Math.sin(this.time)) * 0.45;
    }
  }

  draw(ctx: CanvasRenderingContext2D) {
    if (this.history.length > 1) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(this.history[0].x, this.history[0].y);
      for (let i = 1; i < this.history.length; i++) {
        ctx.lineTo(this.history[i].x, this.history[i].y);
      }
      ctx.strokeStyle = this.color + (this.alpha * 0.22) + ')';
      ctx.lineWidth = this.size * 0.7;
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
    ctx.fillStyle = this.color + this.alpha + ')';
    ctx.fill();
    ctx.restore();
  }
}

class DrawingTipSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  decay: number;
  color: string;

  constructor(x: number, y: number) {
    this.x = x;
    this.y = y;
    const angle = Math.random() * Math.PI * 2;
    const speed = 1.2 + Math.random() * 3.2;
    this.vx = Math.cos(angle) * speed;
    this.vy = Math.sin(angle) * speed;
    this.size = 1.2 + Math.random() * 1.8;
    this.alpha = 1.0;
    this.decay = 0.02 + Math.random() * 0.04;
    const goldHue = 38 + Math.random() * 14;
    this.color = `hsla(${goldHue}, 100%, 65%, `;
  }

  update() {
    this.x += this.vx;
    this.y += this.vy;
    this.vy += 0.04;
    this.vx *= 0.96;
    this.vy *= 0.96;
    this.alpha -= this.decay;
  }

  draw(ctx: CanvasRenderingContext2D) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
    ctx.fillStyle = this.color + this.alpha + ')';
    ctx.fill();
    ctx.restore();
  }
}

export default function LoadingOverlay({ isVisible, variant = 'fullscreen' }: LoadingOverlayProps) {
  const { locale } = useTranslation();
  const [showSlowText, setShowSlowText] = useState(false);
  const [animationPhase, setAnimationPhase] = useState<'intro' | 'float'>('intro');
  
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animationFrameRef = useRef<number | null>(null);
  
  const streaksRef = useRef<LightStreak[]>([]);
  const bgParticlesRef = useRef<BackgroundParticle[]>([]);
  const drawingSparksRef = useRef<DrawingTipSpark[]>([]);
  const timeElapsedRef = useRef<number>(0);
  
  const isFullscreen = variant === 'fullscreen';

  useEffect(() => {
    let slowTextTimer: NodeJS.Timeout;
    let floatPhaseTimer: NodeJS.Timeout;

    if (isVisible) {
      setShowSlowText(false);
      setAnimationPhase('intro');
      timeElapsedRef.current = 0;
      drawingSparksRef.current = [];
      
      slowTextTimer = setTimeout(() => {
        setShowSlowText(true);
      }, 2500);

      floatPhaseTimer = setTimeout(() => {
        setAnimationPhase('float');
      }, 3100);

      return () => {
        clearTimeout(slowTextTimer);
        clearTimeout(floatPhaseTimer);
      };
    } else {
      setShowSlowText(false);
      setAnimationPhase('intro');
    }
  }, [isVisible]);

  // Canvas loop with local size support for card panels
  useEffect(() => {
    if (!isVisible) {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
        animationFrameRef.current = null;
      }
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      if (isFullscreen) {
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
      } else {
        const parent = canvas.parentElement;
        canvas.width = parent ? parent.clientWidth : 600;
        canvas.height = parent ? parent.clientHeight : 400;
      }
    };
    resize();
    window.addEventListener('resize', resize);

    const tx = canvas.width / 2;
    const ty = canvas.height / 2;

    streaksRef.current = Array.from({ length: 5 }, () => new LightStreak(canvas.width, canvas.height));
    bgParticlesRef.current = Array.from({ length: 90 }, () => new BackgroundParticle(canvas.width, canvas.height, tx, ty));
    drawingSparksRef.current = [];

    const startTime = Date.now();

    const loop = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      
      const elapsed = (Date.now() - startTime) / 1000;
      timeElapsedRef.current = elapsed;

      streaksRef.current.forEach(s => {
        s.update();
        s.draw(ctx);
      });

      bgParticlesRef.current.forEach(p => {
        p.update(canvas.width, canvas.height, elapsed);
        p.draw(ctx);
      });

      LOGO_ELEMENTS.forEach((elem) => {
        const progress = (elapsed - elem.delay) / elem.duration;
        if (progress > 0 && progress < 1 && elem.points.length > 0) {
          const ptIdx = Math.floor(progress * (elem.points.length - 1));
          const pt = elem.points[ptIdx];
          
          // Re-calculate local scale factor depending on variant to match layout height limits
          const logoSize = isFullscreen 
            ? Math.max(350, Math.min(canvas.height * 0.52, 620))
            : Math.max(220, Math.min(canvas.height * 0.42, 420));
          const scaleFactor = logoSize / 1254;
          
          const screenX = tx + (pt.x - 627) * scaleFactor;
          const screenY = ty + (pt.y - 627) * scaleFactor;
          
          drawingSparksRef.current.push(new DrawingTipSpark(screenX, screenY));
          drawingSparksRef.current.push(new DrawingTipSpark(screenX, screenY));
        }
      });

      drawingSparksRef.current = drawingSparksRef.current.filter(spark => {
        spark.update();
        spark.draw(ctx);
        return spark.alpha > 0;
      });

      animationFrameRef.current = requestAnimationFrame(loop);
    };

    loop();

    return () => {
      window.removeEventListener('resize', resize);
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
        animationFrameRef.current = null;
      }
    };
  }, [isVisible, isFullscreen]);

  const overlayBg = isFullscreen 
    ? "bg-[#030508]" 
    : "bg-[#161b22]/95 border border-[#30363d] rounded-xl shadow-2xl backdrop-blur-sm min-h-[400px]";

  const overlayPosition = isFullscreen
    ? "fixed inset-0 z-[99999]"
    : "absolute inset-0 z-30 w-full h-full";

  return (
    <div
      className={`${overlayPosition} ${overlayBg} flex flex-col items-center justify-center transition-all duration-500 ease-in-out select-none overflow-hidden`}
      style={{ willChange: 'opacity' }}
    >
      <style>{`
        @keyframes drawStroke {
          0% {
            stroke-dashoffset: 3000;
            opacity: 0;
          }
          10% {
            opacity: 1;
            filter: drop-shadow(0 0 15px rgba(212, 175, 55, 0.95));
          }
          95% {
            stroke-dashoffset: 0;
            opacity: 1;
          }
          100% {
            stroke-dashoffset: 0;
            opacity: 0.12;
          }
        }

        @keyframes fadeInFill {
          0% {
            opacity: 0;
            filter: drop-shadow(0 0 0 rgba(212, 175, 55, 0));
          }
          100% {
            opacity: 1;
            filter: drop-shadow(0 0 30px rgba(212, 175, 55, 0.65)) drop-shadow(0 0 8px var(--color-primary, #14b8a6));
          }
        }

        @keyframes fadeInBloom {
          0% {
            opacity: 0;
            transform: scale(0.7);
          }
          50% {
            opacity: 0.65;
            transform: scale(1.15);
          }
          100% {
            opacity: 0.22;
            transform: scale(1.0);
          }
        }

        @keyframes drawRing {
          0% {
            stroke-dashoffset: 1200;
            opacity: 0;
          }
          50% {
            opacity: 0.45;
          }
          100% {
            stroke-dashoffset: 0;
            opacity: 0.55;
          }
        }

        @keyframes rotateRing {
          0% {
            transform: rotate(0deg);
          }
          100% {
            transform: rotate(360deg);
          }
        }

        @keyframes cinematicIntro {
          0% {
            transform: scale(0.68) translateY(35px) rotate(-2.5deg);
            opacity: 0;
            filter: drop-shadow(0 0 0 rgba(212, 175, 55, 0)) blur(12px);
          }
          15% {
            opacity: 1;
            filter: drop-shadow(0 0 15px rgba(212, 175, 55, 0.35)) blur(0px);
          }
          75% {
            transform: scale(1.015) translateY(-5px) rotate(0.4deg);
          }
          100% {
            transform: scale(1.0) translateY(0px) rotate(0deg);
          }
        }

        @keyframes cinematicFloat {
          0%, 100% {
            transform: scale(1.0) translateY(0px) rotate(0deg);
            filter: drop-shadow(0 0 25px rgba(212, 175, 55, 0.5));
          }
          50% {
            transform: scale(1.032) translateY(-14px) rotate(1.2deg);
            filter: drop-shadow(0 0 40px rgba(212, 175, 55, 0.75)) drop-shadow(0 0 10px var(--color-primary, #14b8a6));
          }
        }

        @keyframes metallicSweep {
          0% {
            transform: translate3d(-150%, 0, 0) rotate(22deg);
          }
          30% {
            transform: translate3d(-150%, 0, 0) rotate(22deg);
          }
          70% {
            transform: translate3d(200%, 0, 0) rotate(22deg);
          }
          100% {
            transform: translate3d(200%, 0, 0) rotate(22deg);
          }
        }

        .logo-stroke-path {
          stroke-dasharray: 3000;
          stroke-dashoffset: 3000;
        }

        .animate-draw-stroke {
          animation: drawStroke 2.2s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }

        .animate-fade-fill {
          animation: fadeInFill 1.3s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }

        .animate-ring {
          stroke-dasharray: 1200;
          stroke-dashoffset: 1200;
          transform-origin: center;
          animation: drawRing 1.8s cubic-bezier(0.22, 1, 0.36, 1) forwards, rotateRing 28s linear infinite;
        }

        .animate-bloom {
          animation: fadeInBloom 1.6s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }

        .animate-cinematic-intro {
          animation: cinematicIntro 2.8s cubic-bezier(0.22, 1, 0.36, 1) forwards;
          transform-origin: center;
        }

        .animate-cinematic-float {
          animation: cinematicFloat 4.2s ease-in-out infinite;
          transform-origin: center;
        }

        .animate-sweep {
          animation: metallicSweep 4.5s cubic-bezier(0.4, 0, 0.2, 1) infinite;
        }
      `}</style>

      <canvas
        ref={canvasRef}
        className="absolute inset-0 pointer-events-none z-0"
        style={{ transform: 'translate3d(0,0,0)' }}
      />

      <div className="flex flex-col items-center justify-center text-center relative z-10 w-full h-full max-w-7xl px-4">
        
        {/* Dynamic size container depending on fullscreen vs content variant */}
        <div 
          className={`flex items-center justify-center relative ${
            isFullscreen 
              ? 'h-[clamp(350px,52vh,620px)] w-[clamp(350px,52vh,620px)]' 
              : 'h-[clamp(220px,38vh,420px)] w-[clamp(220px,38vh,420px)]'
          } ${
            animationPhase === 'intro' ? 'animate-cinematic-intro' : 'animate-cinematic-float'
          }`}
          style={{ willChange: 'transform, filter' }}
        >
          {/* Radial Backlight bloom */}
          {isVisible && (
            <div
              className={`absolute rounded-full bg-yellow-500/10 blur-3xl pointer-events-none z-0 animate-bloom ${
                isFullscreen ? 'inset-8' : 'inset-12'
              }`}
              style={{ animationDelay: '1.0s' }}
            />
          )}

          {/* SVG Vector Logo with gold-to-green gradient fills */}
          <svg
            version="1.0"
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 1254 1254"
            preserveAspectRatio="xMidYMid meet"
            className="w-full h-full select-none pointer-events-none relative z-10"
          >
            <defs>
              {/* Branded gold-to-green primary gradient */}
              <linearGradient id="goldGreenGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#d4af37" />
                <stop offset="60%" stopColor="#d4af37" />
                <stop offset="100%" stopColor="var(--color-primary, #14b8a6)" />
              </linearGradient>

              {/* Shimmer light sweep with gold and teal accents */}
              <linearGradient id="sweepGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="rgba(20, 184, 166, 0)" />
                <stop offset="35%" stopColor="rgba(212, 175, 55, 0)" />
                <stop offset="50%" stopColor="rgba(255, 255, 255, 0.9)" />
                <stop offset="65%" stopColor="var(--color-primary, #14b8a6)" stopOpacity="0.4" />
                <stop offset="100%" stopColor="var(--color-primary, #14b8a6)" stopOpacity="0" />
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
              {isVisible && LOGO_ELEMENTS.map((elem, index) => (
                <path
                  key={`stroke-${index}`}
                  d={elem.d}
                  fill="none"
                  stroke="url(#goldGreenGradient)"
                  strokeWidth="15"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="logo-stroke-path animate-draw-stroke"
                  style={{
                    animationDelay: `${elem.delay}s`,
                    animationDuration: `${elem.duration}s`,
                    willChange: 'stroke-dashoffset, opacity',
                  }}
                />
              ))}
            </g>

            {/* Fills fade-in at the end of drawing sequence */}
            <g transform="translate(0,1254) scale(0.1,-0.1)">
              {isVisible && LOGO_ELEMENTS.map((elem, index) => (
                <path
                  key={`fill-${index}`}
                  d={elem.d}
                  fill="url(#goldGreenGradient)"
                  stroke="none"
                  className="animate-fade-fill"
                  style={{
                    animationDelay: '3.1s', // Wait for outline sequence to finish drawing
                    willChange: 'opacity',
                  }}
                />
              ))}
            </g>

            {/* Slanted metallic sweep shimmers */}
            {isVisible && (
              <g clipPath="url(#logoClip)">
                <rect
                  x="-150%"
                  y="-50%"
                  width="120%"
                  height="200%"
                  fill="url(#sweepGrad)"
                  className="animate-sweep"
                  style={{
                    willChange: 'transform',
                  }}
                />
              </g>
            )}
          </svg>

          {/* Gold brand energy ring */}
          {isVisible && (
            <svg className="absolute w-[114%] h-[114%] inset-[-7%] pointer-events-none z-20">
              <defs>
                <linearGradient id="ringGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="rgba(212, 175, 55, 0)" />
                  <stop offset="50%" stopColor="rgba(255, 238, 170, 0.75)" />
                  <stop offset="100%" stopColor="rgba(212, 175, 55, 0)" />
                </linearGradient>
              </defs>
              <circle
                cx="50%"
                cy="50%"
                r="45%"
                fill="none"
                stroke="url(#ringGradient)"
                strokeWidth="1.8"
                className="animate-ring"
                style={{
                  animationDelay: '1.4s',
                  willChange: 'stroke-dashoffset, opacity',
                }}
              />
            </svg>
          )}
        </div>

        {/* Slow warning label */}
        <div className={`absolute bottom-12 h-6 flex items-center justify-center z-20 ${!isFullscreen ? 'hidden' : ''}`}>
          <span 
            className="text-xs font-semibold tracking-wider text-amber-200/40 uppercase animate-pulse transition-opacity duration-500"
          >
            {locale === 'ar' ? 'جاري تحميل البيانات... الرجاء الانتظار' : 'Loading data... Please wait'}
          </span>
        </div>

      </div>
    </div>
  );
}
