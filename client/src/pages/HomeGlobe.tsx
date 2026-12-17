import { useEffect, useMemo, useRef } from "react";
import Globe, { type GlobeMethods } from "react-globe.gl";

/**
 * Showcase globe for the landing page. The canvas is rendered once at `size` px and scaled by its parent,
 * so scroll growth never re-renders WebGL. Rendering pauses while `active` is false (offscreen).
 * `onGlobe` hands the instance to the parent, which projects annotations with getScreenCoords().
 */
export default function HomeGlobe({ points, shown, active, size, highlight, onGlobe }: {
  points: { id: number; lat: number; lon: number }[]; shown: number; active: boolean; size: number;
  highlight: { id: number; lat: number; lon: number }[]; onGlobe: (g: GlobeMethods) => void;
}) {
  const g = useRef<GlobeMethods | undefined>(undefined);
  const data = useMemo(() => points.slice(0, shown), [points, shown]);
  const rings = useMemo(() => (shown >= points.length ? highlight : []), [shown, points.length, highlight]);

  useEffect(() => {
    const globe = g.current;
    if (!globe) return;
    if (active) globe.resumeAnimation(); else globe.pauseAnimation();
  }, [active]);

  return (
    <Globe
      ref={g}
      width={size}
      height={size}
      backgroundColor="rgba(0,0,0,0)"
      globeImageUrl="/globe/earth-blue-marble.jpg"
      bumpImageUrl="/globe/earth-topology.png"
      showAtmosphere
      atmosphereColor="#b9cfe0"
      atmosphereAltitude={0.11}
      showGraticules
      pointsData={data}
      pointLat="lat"
      pointLng="lon"
      pointColor={() => "#DDB77B"}
      pointAltitude={0.01}
      pointRadius={0.38}
      pointsTransitionDuration={600}
      ringsData={rings}
      ringLat="lat"
      ringLng="lon"
      ringColor={() => (t: number) => `rgba(221,183,123,${0.8 * (1 - t)})`}
      ringMaxRadius={2.4}
      ringPropagationSpeed={1.2}
      ringRepeatPeriod={2400}
      enablePointerInteraction={false}
      onGlobeReady={() => {
        const globe = g.current!;
        globe.pointOfView({ lat: 22, lng: 10, altitude: 1.72 }, 0);
        const c = globe.controls();
        c.autoRotate = true; c.autoRotateSpeed = 0.35; c.enableZoom = false; c.enablePan = false; c.enableRotate = false;
        onGlobe(globe);
      }}
    />
  );
}
