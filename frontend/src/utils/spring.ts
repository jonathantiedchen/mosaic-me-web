export interface SpringOptions {
  from: number;
  to: number;
  /** Starting speed in units per second, e.g. the finger's speed at release */
  velocity?: number;
  /** Seconds to roughly reach the target; lower is snappier */
  response?: number;
  /** 1 settles without overshoot, below 1 bounces */
  damping?: number;
  /** Distance from the target that counts as arrived */
  precision?: number;
  onUpdate: (value: number) => void;
  onRest?: () => void;
}

/** Runs a spring on requestAnimationFrame; returns a function that stops it where it is. */
export function spring({
  from, to, velocity = 0, response = 0.35, damping = 1, precision = 0.001, onUpdate, onRest,
}: SpringOptions): () => void {
  const omega = (2 * Math.PI) / response;
  const step = 1 / 480;
  let value = from;
  let speed = velocity;
  let last = performance.now();
  let frame = 0;

  const tick = (now: number) => {
    let elapsed = Math.min((now - last) / 1000, 0.064);
    last = now;
    for (; elapsed > 0; elapsed -= step) {
      const dt = Math.min(step, elapsed);
      speed += (-omega * omega * (value - to) - 2 * damping * omega * speed) * dt;
      value += speed * dt;
    }
    if (Math.abs(value - to) < precision && Math.abs(speed) < precision * 20) {
      onUpdate(to);
      onRest?.();
      return;
    }
    onUpdate(value);
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(frame);
}

/** How much further a flick travels, like scrolling that slows down */
export function project(velocity: number, decelerationRate = 0.998): number {
  return ((velocity / 1000) * decelerationRate) / (1 - decelerationRate);
}

/** Past an edge, things follow the finger less and less */
export function rubberband(overshoot: number, dimension: number, constant = 0.55): number {
  return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot));
}
