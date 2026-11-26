import React, { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

const _worldPos = new THREE.Vector3();
const _ndcPos = new THREE.Vector3();
const _camPos = new THREE.Vector3();
const _delta = new THREE.Vector3();
const _camDir = new THREE.Vector3();

interface ProjectedWorldDomProps {
  yOffset?: number;
  distanceFactor?: number;
  zIndexRange?: [number, number];
  visible?: boolean;
  syncContent: (container: HTMLDivElement) => void;
}

/**
 * Overlay label 3D->2D berbasis DOM murni (tanpa ReactDOM.createRoot),
 * sehingga bebas dari race condition synchronous unmount di React 19
 * dan tidak membuat root React terisolasi di luar ErrorBoundary.
 */
const DEFAULT_Z_INDEX_RANGE: [number, number] = [10, 0];

const ProjectedWorldDom: React.FC<ProjectedWorldDomProps> = ({
  yOffset = 2.15,
  distanceFactor = 14,
  zIndexRange = DEFAULT_Z_INDEX_RANGE,
  visible = true,
  syncContent,
}) => {
  const { gl, camera, size, events } = useThree();
  const groupRef = useRef<THREE.Group>(null);
  const elRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const lastStateRef = useRef<{
    shown: boolean;
    x: number;
    y: number;
    scale: number;
    zIndex: number;
  }>({
    shown: false,
    x: Number.NaN,
    y: Number.NaN,
    scale: Number.NaN,
    zIndex: -1,
  });

  useEffect(() => {
    if (!visible) return;
    const target =
      (events?.connected as HTMLElement | null | undefined) || gl.domElement.parentElement;
    if (!target) return;

    const el = document.createElement('div');
    el.style.position = 'absolute';
    el.style.top = '0px';
    el.style.left = '0px';
    el.style.transformOrigin = '0 0';
    el.style.pointerEvents = 'none';
    el.style.userSelect = 'none';
    el.style.display = 'none';

    const centered = document.createElement('div');
    centered.style.position = 'absolute';
    centered.style.transform = 'translate3d(-50%, -50%, 0)';
    centered.style.pointerEvents = 'none';
    el.appendChild(centered);

    elRef.current = el;
    contentRef.current = centered;
    lastStateRef.current = {
      shown: false,
      x: Number.NaN,
      y: Number.NaN,
      scale: Number.NaN,
      zIndex: -1,
    };

    syncContent(centered);
    target.appendChild(el);

    return () => {
      elRef.current = null;
      contentRef.current = null;
      if (el.parentNode) {
        el.parentNode.removeChild(el);
      }
    };
  }, [events, gl, syncContent, visible]);

  useEffect(() => {
    if (visible && contentRef.current) {
      syncContent(contentRef.current);
    }
  }, [syncContent, visible]);

  useFrame(() => {
    const el = elRef.current;
    const group = groupRef.current;
    if (!el || !group || !visible) return;

    camera.updateMatrixWorld();
    group.updateWorldMatrix(true, false);
    _worldPos.setFromMatrixPosition(group.matrixWorld);
    _camPos.setFromMatrixPosition(camera.matrixWorld);

    _delta.copy(_worldPos).sub(_camPos);
    camera.getWorldDirection(_camDir);
    const isBehind = _delta.angleTo(_camDir) > Math.PI / 2;

    if (isBehind || size.width <= 0 || size.height <= 0) {
      if (lastStateRef.current.shown) {
        el.style.display = 'none';
        lastStateRef.current.shown = false;
      }
      return;
    }

    _ndcPos.copy(_worldPos).project(camera);
    if (
      !Number.isFinite(_ndcPos.x) ||
      !Number.isFinite(_ndcPos.y) ||
      Math.abs(_ndcPos.x) > 1.35 ||
      Math.abs(_ndcPos.y) > 1.35
    ) {
      if (lastStateRef.current.shown) {
        el.style.display = 'none';
        lastStateRef.current.shown = false;
      }
      return;
    }

    const x = _ndcPos.x * (size.width / 2) + size.width / 2;
    const y = -(_ndcPos.y * (size.height / 2)) + size.height / 2;

    let scale = 1;
    if (distanceFactor !== undefined) {
      if (camera instanceof THREE.OrthographicCamera) {
        scale = camera.zoom * distanceFactor;
      } else if (camera instanceof THREE.PerspectiveCamera) {
        const vFOV = (camera.fov * Math.PI) / 180;
        const dist = Math.max(0.5, _worldPos.distanceTo(_camPos));
        const scaleFOV = 2 * Math.tan(vFOV / 2) * dist;
        scale = scaleFOV > 0 ? distanceFactor / scaleFOV : 1;
      }
      scale = Math.max(0.35, Math.min(1.65, scale));
    }

    const dist = _worldPos.distanceTo(_camPos);
    const span = Math.max(1, camera.far - camera.near);
    const slope = (zIndexRange[1] - zIndexRange[0]) / span;
    const intercept = zIndexRange[1] - slope * camera.far;
    const zIndex = Math.max(0, Math.round(slope * dist + intercept));

    const prev = lastStateRef.current;
    if (!prev.shown) {
      el.style.display = 'block';
      prev.shown = true;
    }
    if (
      Number.isNaN(prev.x) ||
      Math.abs(prev.x - x) > 0.25 ||
      Math.abs(prev.y - y) > 0.25 ||
      Math.abs(prev.scale - scale) > 0.002
    ) {
      el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) scale(${scale.toFixed(3)})`;
      prev.x = x;
      prev.y = y;
      prev.scale = scale;
    }
    if (prev.zIndex !== zIndex) {
      el.style.zIndex = String(zIndex);
      prev.zIndex = zIndex;
    }
  });

  if (!visible) return null;
  return <group ref={groupRef} position={[0, yOffset, 0]} />;
};

interface ProjectedWorldBadgeProps {
  text: string;
  badgeClassName: string;
  yOffset?: number;
  distanceFactor?: number;
  zIndexRange?: [number, number];
  visible?: boolean;
}

export const ProjectedWorldBadge: React.FC<ProjectedWorldBadgeProps> = React.memo(({
  text,
  badgeClassName,
  yOffset = 2.3,
  distanceFactor = 14,
  zIndexRange = DEFAULT_Z_INDEX_RANGE,
  visible = true,
}) => {
  const safeText = String(text ?? '');

  const syncContent = React.useCallback(
    (container: HTMLDivElement) => {
      container.replaceChildren();
      const badge = document.createElement('div');
      badge.className = badgeClassName;
      badge.textContent = safeText;
      container.appendChild(badge);
    },
    [badgeClassName, safeText]
  );

  return (
    <ProjectedWorldDom
      yOffset={yOffset}
      distanceFactor={distanceFactor}
      zIndexRange={zIndexRange}
      visible={visible}
      syncContent={syncContent}
    />
  );
});

interface FloatingTagProps {
  name: string;
  chatBubble?: string | null;
  isSelf?: boolean;
  yOffset?: number;
  visible?: boolean;
}

export const FloatingTag: React.FC<FloatingTagProps> = React.memo(({
  name,
  chatBubble,
  isSelf = false,
  yOffset = 2.15,
  visible = true,
}) => {
  const safeName = String(name ?? '');
  const safeBubble = typeof chatBubble === 'string' && chatBubble.trim().length > 0 ? chatBubble : null;

  const syncContent = React.useCallback(
    (container: HTMLDivElement) => {
      container.replaceChildren();

      const wrapper = document.createElement('div');
      wrapper.className = 'pointer-events-none flex flex-col items-center gap-1 select-none';

      if (safeBubble) {
        const bubbleEl = document.createElement('div');
        bubbleEl.className =
          'max-w-[180px] rounded-xl bg-white px-2.5 py-1 text-[11px] font-medium text-slate-900 shadow-lg border border-slate-300 text-center leading-snug break-words';
        bubbleEl.textContent = safeBubble;
        wrapper.appendChild(bubbleEl);
      }

      const nameEl = document.createElement('div');
      nameEl.className = `whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-semibold shadow ${
        isSelf
          ? 'bg-emerald-950/90 text-emerald-300 border border-emerald-500/50'
          : 'bg-slate-900/90 text-slate-100 border border-slate-700'
      }`;
      nameEl.textContent = safeName;
      wrapper.appendChild(nameEl);

      container.appendChild(wrapper);
    },
    [isSelf, safeBubble, safeName]
  );

  return (
    <ProjectedWorldDom
      yOffset={yOffset}
      distanceFactor={14}
      zIndexRange={DEFAULT_Z_INDEX_RANGE}
      visible={visible}
      syncContent={syncContent}
    />
  );
});
