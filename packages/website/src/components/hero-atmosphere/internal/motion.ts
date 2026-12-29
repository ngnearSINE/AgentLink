// Runs the Understory on the page: reads where the hero's content and the leaves are, feeds the
// cursor to the sprays it reaches, and draws each frame. Nothing reacts to the cursor unless it is
// in the foliage itself; over the header, the headline column or the mockup it counts as away.
import { type Vec, clamp, vec } from "./geometry";
import type { Scene } from "./scene";
import { type SwayingSpray, brushSprays, createSwayingSpray, settleSprays } from "./sway";

/** Data attribute the scene view puts on each spray so the runtime can find it. */
export const SPRAY_ATTR = "data-understory-spray";

/** Page content the cursor is ignored over. */
export interface KeepClear {
  headline: HTMLElement;
  mockup: HTMLElement | null;
}

/** Starts the scene inside `host`. Returns a function that stops it and removes its listeners. */
export function startUnderstory(host: HTMLElement, scene: Scene, keepClear: KeepClear): () => void {
  const stage = new Stage(host, scene, keepClear);
  const resizeObserver = new ResizeObserver(() => stage.relayout());
  resizeObserver.observe(host);
  resizeObserver.observe(keepClear.headline);
  // Webfonts change the headline's width once they arrive.
  const onFontsLoaded = () => stage.relayout();
  document.fonts.addEventListener("loadingdone", onFontsLoaded);
  const stopAnimation = animate(host, stage);
  return () => {
    document.fonts.removeEventListener("loadingdone", onFontsLoaded);
    resizeObserver.disconnect();
    stopAnimation();
    stage.release();
  };
}

/** Pointer tracking and the frame loop. The loop sleeps while the hero is scrolled out of view. */
function animate(host: HTMLElement, stage: Stage): () => void {
  let client: Vec | null = null;
  let previous: Vec | null = null;
  const cursorVelocity = vec(0, 0);
  let frame = 0;
  let last = 0;

  const onPointerMove = (event: PointerEvent) => {
    if (event.pointerType !== "touch") {
      client = vec(event.clientX, event.clientY);
    }
  };
  const onPointerAway = () => {
    client = null;
  };

  const tick = (now: number) => {
    const dt = clamp((now - last) / 1000, 0.001, 1 / 30);
    last = now;
    const k = 1 - Math.exp(-dt * 18);
    if (client && previous) {
      cursorVelocity.x += ((client.x - previous.x) / dt - cursorVelocity.x) * k;
      cursorVelocity.y += ((client.y - previous.y) / dt - cursorVelocity.y) * k;
    } else {
      cursorVelocity.x *= 1 - k;
      cursorVelocity.y *= 1 - k;
    }
    previous = null;
    if (client) {
      previous = { ...client };
    }
    stage.step(dt, client, cursorVelocity);
    frame = requestAnimationFrame(tick);
  };
  const run = () => {
    if (!frame) {
      // The pointer kept moving while the loop slept; that motion is not a brush.
      previous = null;
      cursorVelocity.x = 0;
      cursorVelocity.y = 0;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  };
  const pause = () => {
    cancelAnimationFrame(frame);
    frame = 0;
  };

  const visibility = new IntersectionObserver(([entry]) => {
    if (entry?.isIntersecting) {
      run();
    } else {
      pause();
    }
  });
  visibility.observe(host);
  window.addEventListener("pointermove", onPointerMove, { passive: true });
  document.documentElement.addEventListener("pointerleave", onPointerAway);
  window.addEventListener("blur", onPointerAway);
  return () => {
    pause();
    visibility.disconnect();
    window.removeEventListener("pointermove", onPointerMove);
    document.documentElement.removeEventListener("pointerleave", onPointerAway);
    window.removeEventListener("blur", onPointerAway);
  };
}

/** Where the cursor counts as away, in px: over the header, or near the headline or the mockup. */
const CALM = {
  header: 88,
  headlineGap: 28,
  mockupGap: 12,
} as const;

interface SprayElement {
  model: SwayingSpray;
  element: HTMLElement;
}

/** Where the headline's text starts and ends, across the hero. */
interface Span {
  left: number;
  right: number;
}

/** The scene's elements and the page layout around them, in coordinates relative to the host. */
class Stage {
  private hostRect: DOMRect;
  private headline: Span = { left: 0, right: 0 };
  private readonly sprays: SprayElement[];

  constructor(
    private readonly host: HTMLElement,
    scene: Scene,
    private readonly keepClear: KeepClear,
  ) {
    this.hostRect = host.getBoundingClientRect();
    this.sprays = this.collectSprays(scene);
    this.relayout();
  }

  /** Measures the page again. */
  relayout(): void {
    this.hostRect = this.host.getBoundingClientRect();
    this.measureHeadline();
    for (const spray of this.sprays) {
      spray.model.origin = this.relative(spray.element);
    }
  }

  /** Lets go of the elements: a spray stopped mid-swing returns to its resting tilt. */
  release(): void {
    for (const spray of this.sprays) {
      spray.element.style.transform = "";
    }
  }

  step(dt: number, client: Vec | null, cursorVelocity: Vec): void {
    this.hostRect = this.host.getBoundingClientRect();
    const cursor = this.cursorInFoliage(client);
    if (cursor && Math.abs(cursorVelocity.x) + Math.abs(cursorVelocity.y) > 4) {
      brushSprays(
        this.sprays.map((s) => s.model),
        cursor,
        cursorVelocity,
        dt,
      );
    }
    settleSprays(
      this.sprays.map((s) => s.model),
      dt,
    );
    for (const spray of this.sprays) {
      const { angle, isMoving } = spray.model;
      let transform = "";
      if (isMoving) {
        transform = `rotate(${angle.toFixed(3)}deg)`;
      }
      spray.element.style.transform = transform;
    }
  }

  /**
   * The cursor in host coordinates, or null when it is away or over the header or the page's
   * content.
   */
  private cursorInFoliage(client: Vec | null): Vec | null {
    if (!client) {
      return null;
    }
    const x = client.x - this.hostRect.left;
    const y = client.y - this.hostRect.top;
    if (y < CALM.header) {
      return null;
    }
    if (x > this.headline.left - CALM.headlineGap && x < this.headline.right + CALM.headlineGap) {
      return null;
    }
    const mockup = this.keepClear.mockup?.getBoundingClientRect();
    const gap = CALM.mockupGap;
    const isOverMockup =
      mockup &&
      client.y > mockup.top - gap &&
      client.x > mockup.left - gap &&
      client.x < mockup.right + gap;
    if (isOverMockup) {
      return null;
    }
    return vec(x, y);
  }

  /** The headline's text extent. */
  private measureHeadline(): void {
    const range = document.createRange();
    range.selectNodeContents(this.keepClear.headline);
    const lines = Array.from(range.getClientRects()).filter((r) => r.width > 1);
    const width = this.host.clientWidth;
    this.headline = { left: width / 2, right: width / 2 };
    if (lines.length > 0) {
      const left = Math.min(...lines.map((r) => r.left));
      const right = Math.max(...lines.map((r) => r.right));
      this.headline = { left: left - this.hostRect.left, right: right - this.hostRect.left };
    }
  }

  private relative(element: Element): Vec {
    const r = element.getBoundingClientRect();
    return vec(r.left - this.hostRect.left, r.top - this.hostRect.top);
  }

  private collectSprays(scene: Scene): SprayElement[] {
    const elements = this.host.querySelectorAll<HTMLElement>(`[${SPRAY_ATTR}]`);
    return Array.from(elements).flatMap((element) => {
      const hit = scene.sprays[Number(element.getAttribute(SPRAY_ATTR))]?.hit;
      if (!hit) {
        return [];
      }
      return [{ model: createSwayingSpray(hit), element }];
    });
  }
}
