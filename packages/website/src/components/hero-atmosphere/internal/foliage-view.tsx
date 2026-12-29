import type { CSSProperties } from "react";
import { SPRAY_ATTR } from "./motion";
import { CLEARING, type Layer, type SceneSpray, understoryScene } from "./scene";

// The scene is generated once, when this chunk loads in the browser.
export const SCENE = understoryScene();
const LAYERS: Layer[] = ["far", "mid", "near"];
/** Inline style that also sets CSS custom properties, which `CSSProperties` does not list. */
type StyleWithVariables = CSSProperties & Record<`--${string}`, string>;

const FOLIAGE_STYLE: StyleWithVariables = {
  "--clearing-rx": `${CLEARING.radiusX}px`,
  "--clearing-ry": `${CLEARING.radiusY}px`,
  "--clearing-cy": `${CLEARING.centerY}px`,
};

interface SprayView {
  index: number;
  style: CSSProperties;
  svg: { __html: string };
}

const SPRAYS_BY_LAYER = new Map<Layer, SprayView[]>(
  LAYERS.map((layer) => [
    layer,
    SCENE.sprays.flatMap((spray, index) => {
      if (spray.layer !== layer) {
        return [];
      }
      return [
        {
          index,
          style: sprayStyle(spray),
          svg: { __html: spray.svg },
        },
      ];
    }),
  ]),
);

function sprayStyle(spray: SceneSpray): StyleWithVariables {
  return {
    left: spray.left,
    top: spray.top,
    "--sway": `${spray.sway.degrees}deg`,
    "--sway-duration": `${spray.sway.duration}s`,
    "--sway-delay": `${spray.sway.delay}s`,
    "--drift-duration": `${spray.sway.driftDuration}s`,
  };
}

/** The sprays in three depths, cleared around the hero's words. */
export function Foliage() {
  return (
    <div className="understory-foliage" style={FOLIAGE_STYLE}>
      {LAYERS.map((layer) => (
        <div key={layer} className={`understory-layer understory-${layer}`}>
          {SPRAYS_BY_LAYER.get(layer)?.map((view) => (
            <SprayElement key={view.index} view={view} />
          ))}
        </div>
      ))}
    </div>
  );
}

function SprayElement({ view }: { view: SprayView }) {
  const attributes = { [SPRAY_ATTR]: view.index };
  return (
    <div {...attributes} className="understory-spray" style={view.style}>
      <svg
        width="1"
        height="1"
        overflow="visible"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
        dangerouslySetInnerHTML={view.svg}
      />
    </div>
  );
}
