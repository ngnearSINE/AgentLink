import { type RefObject, useEffect, useRef } from "react";
import { Foliage, SCENE } from "./foliage-view";
import { type KeepClear, startUnderstory } from "./motion";

interface UnderstorySceneProps {
  headlineRef: RefObject<HTMLElement | null>;
  mockupRef: RefObject<HTMLElement | null>;
  animate: boolean;
}

export default function UnderstoryScene({ headlineRef, mockupRef, animate }: UnderstorySceneProps) {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    const headline = headlineRef.current;
    if (!host || !headline || !animate) {
      return undefined;
    }
    const keepClear: KeepClear = { headline, mockup: mockupRef.current };
    return startUnderstory(host, SCENE, keepClear);
  }, [animate, headlineRef, mockupRef]);

  return (
    <div ref={hostRef} className="understory" aria-hidden="true">
      <Foliage />
      <div className="understory-top-fade" />
    </div>
  );
}
