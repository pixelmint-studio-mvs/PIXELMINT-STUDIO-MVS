"use client";

import { useEffect, useMemo, useRef } from "react";
import { cn } from "@/lib/utils";

interface TrailConfig {
  imageLifespan: number;
  inDuration: number;
  outDuration: number;
  staggerIn: number;
  staggerOut: number;
  slideDuration: number;
  slideEasing: string;
  easing: string;
}

export interface PixelatedImageTrailProps {
  className?: string;
  images?: readonly string[] | string[];
  config?: Partial<TrailConfig>;
  slices?: number;
  spawnThreshold?: number;
  smoothing?: number;
  imageSize?: number;
}

const DEFAULT_CONFIG: TrailConfig = {
  imageLifespan: 1600,
  inDuration: 360,
  outDuration: 520,
  staggerIn: 32,
  staggerOut: 22,
  slideDuration: 1200,
  slideEasing: "cubic-bezier(0.16, 1, 0.3, 1)",
  easing: "cubic-bezier(0.16, 1, 0.3, 1)",
};

const DEFAULT_IMAGES = [
  "/media/brand/pixelmint-society-logo/800.webp",
  "/media/logos/archidraft-app-logo/800.webp",
  "/media/posters/100k-celebration-poster/800.webp",
];
const MAX_ACTIVE_IMAGES = 16;

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

export function PixelatedImageTrail({
  className,
  images,
  config: configOverride = {},
  slices = 6,
  spawnThreshold = 20,
  smoothing = 0.35,
  imageSize = 240,
}: PixelatedImageTrailProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const animationFrameRef = useRef<number | null>(null);
  const currentImageIndexRef = useRef(0);
  const validImagesRef = useRef<string[]>([]);
  const timeoutsRef = useRef<number[]>([]);
  const activeImagesRef = useRef<HTMLDivElement[]>([]);
  const pointerActiveRef = useRef(false);
  const pointerPosRef = useRef({ x: 0, y: 0 });
  const lastSpawnPosRef = useRef({ x: 0, y: 0 });
  const interpolatedPointerPosRef = useRef({ x: 0, y: 0 });

  const finalImages = useMemo(() => {
    if (images && images.length) {
      return Array.isArray(images) ? [...images] : Object.values(images);
    }
    return DEFAULT_IMAGES;
  }, [images]);

  const finalImagesKey = finalImages.join("|");
  const config = useMemo(() => ({ ...DEFAULT_CONFIG, ...configOverride }), [configOverride]);

  // Pre-populate pool immediately so images spawn on the very first pixel
  useEffect(() => {
    let isActive = true;
    validImagesRef.current = [...finalImages];

    finalImages.forEach((src) => {
      const img = new Image();
      img.onload = () => {
        if (!isActive) return;
        if (!validImagesRef.current.includes(src)) {
          validImagesRef.current.push(src);
        }
      };
      img.src = src;
    });

    return () => {
      isActive = false;
    };
  }, [finalImagesKey, finalImages]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // Attach to stage container (parentElement) or container itself
    const stage = container.parentElement || container;

    const safeSlices = Math.max(1, Math.floor(slices));
    const safeSmoothing = clamp(smoothing, 0.01, 1);
    const safeSpawnThreshold = Math.max(1, spawnThreshold);
    const safeImageSize = Math.max(40, imageSize);
    const getSliceDelay = (index: number, stagger: number) =>
      Math.abs(index - (safeSlices - 1) / 2) * stagger;
    const getMaxSliceDelay = (stagger: number) => ((safeSlices - 1) / 2) * stagger;

    const schedule = (callback: () => void, delay: number) => {
      const timeout = window.setTimeout(() => {
        timeoutsRef.current = timeoutsRef.current.filter((id) => id !== timeout);
        callback();
      }, delay);

      timeoutsRef.current.push(timeout);
      return timeout;
    };

    const createTrailImage = () => {
      const pool = validImagesRef.current.length ? validImagesRef.current : finalImages;
      if (!pool.length) return;

      const imageSource = pool[currentImageIndexRef.current % pool.length];
      currentImageIndexRef.current = (currentImageIndexRef.current + 1) % pool.length;

      const startX = interpolatedPointerPosRef.current.x - safeImageSize / 2;
      const startY = interpolatedPointerPosRef.current.y - safeImageSize / 2;

      // Graceful trajectory momentum (GPU accelerated)
      const vx = pointerPosRef.current.x - interpolatedPointerPosRef.current.x;
      const vy = pointerPosRef.current.y - interpolatedPointerPosRef.current.y;
      const speed = Math.hypot(vx, vy);
      const driftDist = Math.min(36, Math.max(10, speed * 0.8));
      const angle = Math.atan2(vy, vx);

      const driftX = speed > 0.5 ? Math.cos(angle) * driftDist : (Math.random() * 16 - 8);
      const driftY = speed > 0.5 ? Math.sin(angle) * driftDist : (Math.random() * 16 - 8);

      const imageElement = document.createElement("div");
      const layerFragment = document.createDocumentFragment();

      Object.assign(imageElement.style, {
        position: "absolute",
        left: `${startX}px`,
        top: `${startY}px`,
        width: `${safeImageSize}px`,
        height: `${safeImageSize}px`,
        pointerEvents: "none",
        overflow: "hidden",
        borderRadius: "14px",
        opacity: "1",
        transform: "translate3d(0, 0, 0) scale(0.96)",
        transition: `transform ${config.slideDuration}ms ${config.slideEasing}, opacity ${config.outDuration}ms ${config.easing}`,
        willChange: "transform, opacity",
        zIndex: "10",
        filter: "drop-shadow(0 16px 28px rgba(0, 0, 0, 0.55)) drop-shadow(0 0 12px rgba(8, 199, 122, 0.2))",
        contain: "layout style paint",
        backfaceVisibility: "hidden",
      });

      const layers: HTMLDivElement[] = [];

      for (let index = 0; index < safeSlices; index += 1) {
        const sliceSize = 100 / safeSlices;
        const startClipY = index * sliceSize;
        const endClipY = (index + 1) * sliceSize;
        const layer = document.createElement("div");
        const imageLayer = document.createElement("div");

        // Initial state: slit closed along center (50%)
        Object.assign(layer.style, {
          position: "absolute",
          inset: "0",
          top: "0",
          left: "0",
          right: "0",
          bottom: "0",
          width: "100%",
          height: "100%",
          overflow: "hidden",
          clipPath: `polygon(50% ${startClipY}%, 50% ${startClipY}%, 50% ${endClipY}%, 50% ${endClipY}%)`,
          transition: `clip-path ${config.inDuration}ms ${config.easing}`,
          transitionDelay: `${getSliceDelay(index, config.staggerIn)}ms`,
          transform: "translateZ(0)",
          backfaceVisibility: "hidden",
          willChange: "clip-path",
          contain: "layout style",
        });
        layer.style.setProperty('-webkit-clip-path', `polygon(50% ${startClipY}%, 50% ${startClipY}%, 50% ${endClipY}%, 50% ${endClipY}%)`);

        Object.assign(imageLayer.style, {
          position: "absolute",
          inset: "0",
          top: "0",
          left: "0",
          width: "100%",
          height: "100%",
          backgroundImage: `url("${imageSource}")`,
          backgroundSize: "cover",
          backgroundPosition: "center",
          borderRadius: "14px",
          transform: "translateZ(0)",
          backfaceVisibility: "hidden",
          boxShadow: "inset 0 0 0 1px rgba(255, 255, 255, 0.12), inset 0 0 20px rgba(8, 199, 122, 0.1)",
        });

        layer.appendChild(imageLayer);
        layerFragment.appendChild(layer);
        layers.push(layer);
      }

      imageElement.appendChild(layerFragment);
      container.appendChild(imageElement);
      activeImagesRef.current.push(imageElement);

      while (activeImagesRef.current.length > MAX_ACTIVE_IMAGES) {
        activeImagesRef.current.shift()?.remove();
      }

      // Force reflow so browser commits initial 50% state
      void imageElement.offsetWidth;

      // Animate slices open from center and GPU slide toward target
      requestAnimationFrame(() => {
        if (imageElement.parentElement !== container) return;

        imageElement.style.transform = `translate3d(${driftX}px, ${driftY}px, 0) scale(1)`;

        layers.forEach((layer, index) => {
          const sliceSize = 100 / safeSlices;
          const startClipY = index * sliceSize;
          const endClipY = (index + 1) * sliceSize;

          layer.style.clipPath = `polygon(0% ${startClipY}%, 100% ${startClipY}%, 100% ${endClipY}%, 0% ${endClipY}%)`;
          layer.style.setProperty('-webkit-clip-path', `polygon(0% ${startClipY}%, 100% ${startClipY}%, 100% ${endClipY}%, 0% ${endClipY}%)`);
        });
      });

      // Scheduled exit: slices collapse smoothly back to center slit
      schedule(() => {
        imageElement.style.opacity = "0";
        imageElement.style.transform = `translate3d(${driftX}px, ${driftY + 10}px, 0) scale(0.92)`;

        layers.forEach((layer, index) => {
          const sliceSize = 100 / safeSlices;
          const startClipY = index * sliceSize;
          const endClipY = (index + 1) * sliceSize;

          layer.style.transition = `clip-path ${config.outDuration}ms ${config.easing}`;
          layer.style.transitionDelay = `${getSliceDelay(index, config.staggerOut)}ms`;
          layer.style.clipPath = `polygon(50% ${startClipY}%, 50% ${startClipY}%, 50% ${endClipY}%, 50% ${endClipY}%)`;
          layer.style.setProperty('-webkit-clip-path', `polygon(50% ${startClipY}%, 50% ${startClipY}%, 50% ${endClipY}%, 50% ${endClipY}%)`);
        });

        schedule(() => {
          activeImagesRef.current = activeImagesRef.current.filter((element) => element !== imageElement);
          imageElement.remove();
        }, config.outDuration + getMaxSliceDelay(config.staggerOut) + 60);
      }, config.imageLifespan);
    };

    const updatePointer = (clientX: number, clientY: number) => {
      const rect = stage.getBoundingClientRect();
      const nextPosition = {
        x: clientX - rect.left,
        y: clientY - rect.top,
      };

      pointerPosRef.current = nextPosition;

      if (!pointerActiveRef.current) {
        pointerActiveRef.current = true;
        interpolatedPointerPosRef.current = nextPosition;
        lastSpawnPosRef.current = nextPosition;
        createTrailImage();
      }
    };

    const handlePointerLeave = () => {
      pointerActiveRef.current = false;
    };

    const distanceFromLastSpawn = () => {
      const dx = interpolatedPointerPosRef.current.x - lastSpawnPosRef.current.x;
      const dy = interpolatedPointerPosRef.current.y - lastSpawnPosRef.current.y;
      return Math.hypot(dx, dy);
    };

    const render = () => {
      if (pointerActiveRef.current) {
        interpolatedPointerPosRef.current = {
          x: interpolatedPointerPosRef.current.x + (pointerPosRef.current.x - interpolatedPointerPosRef.current.x) * safeSmoothing,
          y: interpolatedPointerPosRef.current.y + (pointerPosRef.current.y - interpolatedPointerPosRef.current.y) * safeSmoothing,
        };

        if (distanceFromLastSpawn() > safeSpawnThreshold) {
          lastSpawnPosRef.current = { ...interpolatedPointerPosRef.current };
          createTrailImage();
        }
      }

      animationFrameRef.current = requestAnimationFrame(render);
    };

    const onPointerMove = (e: PointerEvent) => updatePointer(e.clientX, e.clientY);
    const onPointerEnter = (e: PointerEvent) => updatePointer(e.clientX, e.clientY);
    const onPointerDown = (e: PointerEvent) => updatePointer(e.clientX, e.clientY);
    const onMouseMove = (e: MouseEvent) => updatePointer(e.clientX, e.clientY);

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches && e.touches[0]) {
        updatePointer(e.touches[0].clientX, e.touches[0].clientY);
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches && e.touches[0]) {
        updatePointer(e.touches[0].clientX, e.touches[0].clientY);
      }
    };

    // Attach to both stage and container to ensure zero missed interactions
    stage.addEventListener("pointerenter", onPointerEnter);
    stage.addEventListener("pointermove", onPointerMove);
    stage.addEventListener("pointerdown", onPointerDown);
    stage.addEventListener("pointerleave", handlePointerLeave);
    stage.addEventListener("pointerup", handlePointerLeave);
    stage.addEventListener("pointercancel", handlePointerLeave);
    stage.addEventListener("mousemove", onMouseMove);
    stage.addEventListener("touchmove", onTouchMove, { passive: true });
    stage.addEventListener("touchstart", onTouchStart, { passive: true });
    stage.addEventListener("touchend", handlePointerLeave);

    container.addEventListener("pointerenter", onPointerEnter);
    container.addEventListener("pointermove", onPointerMove);
    container.addEventListener("pointerdown", onPointerDown);
    container.addEventListener("mousemove", onMouseMove);

    animationFrameRef.current = requestAnimationFrame(render);

    return () => {
      stage.removeEventListener("pointerenter", onPointerEnter);
      stage.removeEventListener("pointermove", onPointerMove);
      stage.removeEventListener("pointerdown", onPointerDown);
      stage.removeEventListener("pointerleave", handlePointerLeave);
      stage.removeEventListener("pointerup", handlePointerLeave);
      stage.removeEventListener("pointercancel", handlePointerLeave);
      stage.removeEventListener("mousemove", onMouseMove);
      stage.removeEventListener("touchmove", onTouchMove);
      stage.removeEventListener("touchstart", onTouchStart);
      stage.removeEventListener("touchend", handlePointerLeave);

      container.removeEventListener("pointerenter", onPointerEnter);
      container.removeEventListener("pointermove", onPointerMove);
      container.removeEventListener("pointerdown", onPointerDown);
      container.removeEventListener("mousemove", onMouseMove);

      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }

      timeoutsRef.current.forEach((timeout) => clearTimeout(timeout));
      timeoutsRef.current = [];
      activeImagesRef.current = [];
      container.replaceChildren();
      pointerActiveRef.current = false;
    };
  }, [
    config.easing,
    config.imageLifespan,
    config.inDuration,
    config.outDuration,
    config.slideDuration,
    config.slideEasing,
    config.staggerIn,
    config.staggerOut,
    finalImages,
    imageSize,
    slices,
    smoothing,
    spawnThreshold,
  ]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className={cn("pixelated-trail-container absolute inset-0 overflow-hidden pointer-events-auto touch-none cursor-crosshair z-10", className)}
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        width: "100%",
        height: "100%",
        overflow: "hidden",
        pointerEvents: "auto",
        touchAction: "none",
        cursor: "crosshair",
        zIndex: 10,
      }}
    />
  );
}

export default PixelatedImageTrail;
