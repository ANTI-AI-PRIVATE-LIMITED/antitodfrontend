import React from 'react';

interface AuthShield3DProps {
  signup: boolean;
}

type Point2D = [number, number];

// Exact normalized contours extracted from public/logo-mark.png (Comp 1: outer crest,
// Comp 2: sweeping inner chevron ribbon, Comp 3: lower V-guard).
const OUTER_CREST_PTS: Point2D[] = [
  [0.006, 1.71],
  [0.275, 1.629],
  [1.718, 1.112],
  [1.725, 0.012],
  [1.667, -0.231],
  [1.62, -0.35],
  [1.594, -0.376],
  [1.552, -0.354],
  [1.44, -0.237],
  [1.394, -0.144],
  [1.412, 0.006],
  [1.412, 0.856],
  [1.399, 0.888],
  [0.631, 1.167],
  [0.006, 1.372],
  [-1.391, 0.881],
  [-1.4, 0.025],
  [-1.373, -0.119],
  [-1.32, -0.25],
  [-1.507, -0.5],
  [-1.535, -0.512],
  [-1.654, -0.269],
  [-1.706, -0.075],
  [-1.71, 1.106],
];

const INNER_CHEVRON_PTS: Point2D[] = [
  [-0.025, 0.979],
  [0.044, 0.979],
  [0.112, 0.944],
  [0.649, 0.319],
  [0.706, 0.219],
  [0.703, 0.156],
  [0.68, 0.137],
  [0.694, 0.107],
  [0.85, 0.06],
  [1.106, -0.112],
  [1.373, -0.4],
  [1.478, -0.556],
  [1.475, -0.601],
  [1.312, -0.625],
  [1.094, -0.625],
  [0.95, -0.574],
  [0.75, -0.4],
  [0.469, -0.1],
  [0.256, 0.05],
  [0.251, 0.068],
  [0.292, 0.106],
  [0.279, 0.15],
  [0.019, 0.424],
  [-0.074, 0.331],
  [-0.869, -0.662],
  [-1.075, -0.749],
  [-1.344, -0.75],
  [-1.381, -0.731],
  [-1.387, -0.7],
  [-1.356, -0.65],
  [-0.794, 0.038],
  [-0.099, 0.931],
];

const LOWER_GUARD_PTS: Point2D[] = [
  [0.888, -0.79],
  [1.05, -0.843],
  [1.249, -0.851],
  [1.212, -0.912],
  [0.919, -1.168],
  [0.656, -1.354],
  [0.3, -1.573],
  [0.012, -1.724],
  [-0.288, -1.567],
  [-0.75, -1.273],
  [-1.069, -1.037],
  [-1.131, -0.969],
  [-0.931, -0.935],
  [-0.769, -0.865],
  [-0.35, -1.16],
  [0.019, -1.356],
  [0.262, -1.229],
  [0.456, -1.104],
];

function buildShape(THREE: typeof import('three'), pts: Point2D[]) {
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    shape.lineTo(pts[i][0], pts[i][1]);
  }
  shape.closePath();
  return shape;
}

/**
 * Interactive 3D metallic ANTITODE logo extruded directly from the brand mark contours.
 * Floats freely on the dark page with pointer parallax, drag spin, and gentle front sway.
 */
export const AuthShield3D: React.FC<AuthShield3DProps> = ({ signup }) => {
  const stageRef = React.useRef<HTMLDivElement>(null);
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const [webglReady, setWebglReady] = React.useState(false);
  const [isDragging, setIsDragging] = React.useState(false);

  React.useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas) return;

    let disposed = false;
    let frameId = 0;
    let resizeObserver: ResizeObserver | null = null;
    let cleanupListeners: (() => void) | null = null;
    let disposeScene: (() => void) | null = null;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    import('three')
      .then((THREE) => {
        if (disposed || !stage || !canvas) return;

        let renderer: InstanceType<typeof THREE.WebGLRenderer>;
        try {
          renderer = new THREE.WebGLRenderer({
            canvas,
            alpha: true,
            antialias: true,
            powerPreference: 'high-performance',
          });
        } catch {
          setWebglReady(false);
          return;
        }

        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.1;

        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
        camera.position.set(0, 0, 9.4);

        // Studio lighting to catch brushed crimson bevel edges cleanly
        scene.add(new THREE.AmbientLight('#ffffff', 0.5));

        const keyLight = new THREE.DirectionalLight('#ff6e66', 2.4);
        keyLight.position.set(4.5, 5.5, 7.0);
        scene.add(keyLight);

        const fillLight = new THREE.DirectionalLight('#ffffff', 0.9);
        fillLight.position.set(-5.0, 2.5, 5.0);
        scene.add(fillLight);

        const rimLight = new THREE.DirectionalLight('#9ca3af', 1.1);
        rimLight.position.set(0, -5.0, -3.5);
        scene.add(rimLight);

        const logoGroup = new THREE.Group();
        scene.add(logoGroup);

        const disposables: Array<{ dispose: () => void }> = [];

        const extrudeOpts = {
          depth: 0.2,
          bevelEnabled: true,
          bevelThickness: 0.036,
          bevelSize: 0.024,
          bevelSegments: 4,
          curveSegments: 12,
        };

        const crestMat = new THREE.MeshStandardMaterial({
          color: '#e6342e',
          roughness: 0.25,
          metalness: 0.55,
          emissive: '#540f0d',
          emissiveIntensity: 0.34,
        });

        const chevronMat = new THREE.MeshStandardMaterial({
          color: '#f2443d',
          roughness: 0.22,
          metalness: 0.5,
          emissive: '#691310',
          emissiveIntensity: 0.4,
        });
        disposables.push(crestMat, chevronMat);

        const outerGeo = new THREE.ExtrudeGeometry(buildShape(THREE, OUTER_CREST_PTS), extrudeOpts);
        const outerMesh = new THREE.Mesh(outerGeo, crestMat);
        outerMesh.position.z = -0.08;
        logoGroup.add(outerMesh);
        disposables.push(outerGeo);

        const lowerGeo = new THREE.ExtrudeGeometry(buildShape(THREE, LOWER_GUARD_PTS), extrudeOpts);
        const lowerMesh = new THREE.Mesh(lowerGeo, crestMat);
        lowerMesh.position.z = -0.08;
        logoGroup.add(lowerMesh);
        disposables.push(lowerGeo);

        const chevronGeo = new THREE.ExtrudeGeometry(buildShape(THREE, INNER_CHEVRON_PTS), {
          ...extrudeOpts,
          depth: 0.22,
        });
        const chevronMesh = new THREE.Mesh(chevronGeo, chevronMat);
        chevronMesh.position.z = 0.04;
        logoGroup.add(chevronMesh);
        disposables.push(chevronGeo);

        // Pointer tilt & drag rotation
        let hoverTargetX = 0;
        let hoverTargetY = 0;
        let dragRotX = 0;
        let dragRotY = 0;
        let pointerDown = false;
        let lastX = 0;
        let lastY = 0;

        const updateSize = () => {
          const rect = stage.getBoundingClientRect();
          const w = Math.max(1, Math.floor(rect.width));
          const h = Math.max(1, Math.floor(rect.height));
          renderer.setSize(w, h, false);
          camera.aspect = w / h;
          const fitScale = Math.min(1.02, (w / h) * 1.1);
          logoGroup.scale.setScalar(Math.max(0.75, fitScale));
          camera.updateProjectionMatrix();
        };

        updateSize();
        resizeObserver = new ResizeObserver(updateSize);
        resizeObserver.observe(stage);

        const onPointerDown = (e: PointerEvent) => {
          pointerDown = true;
          lastX = e.clientX;
          lastY = e.clientY;
          setIsDragging(true);
          canvas.setPointerCapture?.(e.pointerId);
        };

        const onPointerMove = (e: PointerEvent) => {
          const rect = stage.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) {
            hoverTargetY = ((e.clientX - rect.left) / rect.width - 0.5) * 0.36;
            hoverTargetX = ((e.clientY - rect.top) / rect.height - 0.5) * -0.24;
          }
          if (pointerDown) {
            const dx = e.clientX - lastX;
            const dy = e.clientY - lastY;
            dragRotY += dx * 0.0085;
            dragRotX += dy * 0.0085;
            lastX = e.clientX;
            lastY = e.clientY;
          }
        };

        const onPointerUp = (e: PointerEvent) => {
          if (!pointerDown) return;
          pointerDown = false;
          setIsDragging(false);
          canvas.releasePointerCapture?.(e.pointerId);
        };

        const onPointerLeave = () => {
          hoverTargetX = 0;
          hoverTargetY = 0;
        };

        stage.addEventListener('pointermove', onPointerMove);
        stage.addEventListener('pointerleave', onPointerLeave);
        canvas.addEventListener('pointerdown', onPointerDown);
        window.addEventListener('pointerup', onPointerUp);

        cleanupListeners = () => {
          stage.removeEventListener('pointermove', onPointerMove);
          stage.removeEventListener('pointerleave', onPointerLeave);
          canvas.removeEventListener('pointerdown', onPointerDown);
          window.removeEventListener('pointerup', onPointerUp);
        };

        const baseYaw = signup ? -0.14 : 0.14;
        const basePitch = 0.06;
        let currentTiltX = 0;
        let currentTiltY = 0;
        let prevTime = performance.now();
        let hasMarkedReady = false;

        const animate = (now: number) => {
          if (disposed || document.hidden) return;
          const dt = Math.min(0.05, (now - prevTime) / 1000);
          prevTime = now;

          if (!pointerDown) {
            dragRotX *= Math.pow(0.92, dt * 60);
            dragRotY *= Math.pow(0.96, dt * 60);
          }

          currentTiltX += (hoverTargetX - currentTiltX) * Math.min(1, dt * 6);
          currentTiltY += (hoverTargetY - currentTiltY) * Math.min(1, dt * 6);

          const swayY = prefersReducedMotion ? 0 : Math.sin(now * 0.0009) * 0.25;
          const swayX = prefersReducedMotion ? 0 : Math.cos(now * 0.0007) * 0.08;
          const floatY = prefersReducedMotion ? 0 : Math.sin(now * 0.0011) * 0.07;

          logoGroup.position.y = floatY;
          logoGroup.rotation.y = baseYaw + swayY + currentTiltY + dragRotY;
          logoGroup.rotation.x = basePitch + swayX + currentTiltX + dragRotX;

          renderer.render(scene, camera);

          if (!hasMarkedReady) {
            hasMarkedReady = true;
            setWebglReady(true);
          }

          if (!prefersReducedMotion || pointerDown) {
            frameId = requestAnimationFrame(animate);
          }
        };

        frameId = requestAnimationFrame(animate);

        const syncVisibility = () => {
          cancelAnimationFrame(frameId);
          if (!document.hidden) frameId = requestAnimationFrame(animate);
        };
        document.addEventListener('visibilitychange', syncVisibility);

        disposeScene = () => {
          document.removeEventListener('visibilitychange', syncVisibility);
          for (const item of disposables) item.dispose();
          renderer.dispose();
        };
      })
      .catch(() => {
        if (!disposed) setWebglReady(false);
      });

    return () => {
      disposed = true;
      if (frameId) cancelAnimationFrame(frameId);
      resizeObserver?.disconnect();
      cleanupListeners?.();
      disposeScene?.();
    };
  }, [signup]);

  return (
    <div ref={stageRef} className="signal-shield-stage">
      <img
        src="/logo-mark.png"
        alt=""
        className={`signal-shield-fallback ${webglReady ? 'is-hidden' : ''}`}
      />
      <canvas
        ref={canvasRef}
        className={`signal-shield-canvas ${webglReady ? 'is-ready' : ''} ${isDragging ? 'is-dragging' : ''}`}
      />
    </div>
  );
};
