/**
 * `@mrmeg/expo-ui/animated-lite`: React Native's `Animated` for web, about a tenth
 * of the size. Metro resolves `react-native-web`'s `Animated` to this in every web
 * bundle (`webAnimatedModule` in `@mrmeg/expo-metro`). Native never loads it.
 *
 * Holding to the real module's behavior is what makes the swap safe: the math and
 * the ordering of callbacks follow react-native-web's `Animated`, and
 * `__tests__/animatedLite.test.tsx` runs both side by side, frame by frame.
 *
 * Left out, and loud when used: `Animated.FlatList` and `Animated.SectionList`
 * (they would put `VirtualizedList` on every page), `Animated.Color`, and the
 * native event helpers. See `unsupported` at the bottom.
 */
import { forwardRef, useLayoutEffect, useReducer, type ComponentType } from "react";
import { Easing, Image, ScrollView, Text, View, processColor, type Animated as RNAnimated } from "react-native";

type Listener = (state: { value: number }) => void;
type EndCallback = (result: { finished: boolean }) => void;
type EasingFn = (value: number) => number;

const requestFrame = (callback: () => void): unknown =>
  typeof requestAnimationFrame === "function" ? requestAnimationFrame(callback) : setTimeout(callback, 16);

const cancelFrame = (handle: unknown) => {
  if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(handle as number);
  else clearTimeout(handle as ReturnType<typeof setTimeout>);
};

let nextListenerId = 1;

class AnimatedNode {
  private listeners = new Map<string, () => void>();
  /** Only values call their listeners; the real module never calls a derived node's. */
  protected callsListeners = false;

  __getValue(): number | string {
    throw new Error("Animated node has no value");
  }

  /** Calls `notify` whenever this node's value may have changed. Returns the unsubscribe. */
  __subscribe(_notify: () => void): () => void {
    return () => {};
  }

  addListener(callback: Listener): string {
    const id = String(nextListenerId++);
    this.listeners.set(
      id,
      this.callsListeners ? this.__subscribe(() => callback({ value: this.__getValue() as number })) : () => {},
    );
    return id;
  }

  removeListener(id: string) {
    this.listeners.get(id)?.();
    this.listeners.delete(id);
  }

  removeAllListeners() {
    for (const id of [...this.listeners.keys()]) this.removeListener(id);
  }

  hasListeners() {
    return this.listeners.size > 0;
  }

  interpolate(config: InterpolationConfig): AnimatedNode {
    return new AnimatedInterpolation(this, config);
  }

  toJSON() {
    return this.__getValue();
  }
}

// ---------------------------------------------------------------------------
// Interpolation
// ---------------------------------------------------------------------------

type Extrapolate = "extend" | "identity" | "clamp";

interface InterpolationConfig {
  inputRange: readonly number[];
  outputRange: readonly number[] | readonly string[];
  easing?: EasingFn;
  extrapolate?: Extrapolate;
  extrapolateLeft?: Extrapolate;
  extrapolateRight?: Extrapolate;
}

function interpolateSegment(
  input: number,
  inputMin: number,
  inputMax: number,
  outputMin: number,
  outputMax: number,
  easing: EasingFn,
  left: Extrapolate,
  right: Extrapolate,
): number {
  let result = input;
  if (result < inputMin) {
    if (left === "identity") return result;
    if (left === "clamp") result = inputMin;
  }
  if (result > inputMax) {
    if (right === "identity") return result;
    if (right === "clamp") result = inputMax;
  }
  if (outputMin === outputMax) return outputMin;
  if (inputMin === inputMax) return input <= inputMin ? outputMin : outputMax;
  if (inputMin === -Infinity) result = -result;
  else if (inputMax === Infinity) result = result - inputMin;
  else result = (result - inputMin) / (inputMax - inputMin);
  result = easing(result);
  if (outputMin === -Infinity) result = -result;
  else if (outputMax === Infinity) result = result + outputMin;
  else result = result * (outputMax - outputMin) + outputMin;
  return result;
}

function numericInterpolator(config: InterpolationConfig, outputRange: readonly number[]) {
  const { inputRange } = config;
  const easing = config.easing ?? ((value: number) => value);
  const left = config.extrapolateLeft ?? config.extrapolate ?? "extend";
  const right = config.extrapolateRight ?? config.extrapolate ?? "extend";
  return (input: number) => {
    let index = 1;
    for (; index < inputRange.length - 1; index++) {
      if (inputRange[index] >= input) break;
    }
    index -= 1;
    return interpolateSegment(
      input,
      inputRange[index],
      inputRange[index + 1],
      outputRange[index],
      outputRange[index + 1],
      easing,
      left,
      right,
    );
  };
}

const NUMBER_IN_STRING = /[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/g;

/** A color as `rgba(r, g, b, a)`, anything else as it came. */
function colorToRgba(input: string): string {
  const argb = processColor(input) as number | null | undefined;
  if (typeof argb !== "number") return input;
  const red = (argb >>> 16) & 255;
  const green = (argb >>> 8) & 255;
  const blue = argb & 255;
  const alpha = (argb >>> 24) / 255;
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}

function stringInterpolator(config: InterpolationConfig, strings: readonly string[]) {
  const outputs = strings.map(colorToRgba);
  const columns = outputs.map((output) => (output.match(NUMBER_IN_STRING) ?? []).map(Number));
  const interpolators = (columns[0] ?? []).map((_, column) =>
    numericInterpolator(config, columns.map((row) => row[column])),
  );
  const round = /^rgba?\(/.test(outputs[0]);
  return (input: number) => {
    let column = 0;
    return outputs[0].replace(NUMBER_IN_STRING, () => {
      const value = +interpolators[column](input);
      column += 1;
      if (!round) return String(value);
      return String(column < 4 ? Math.round(value) : Math.round(value * 1000) / 1000);
    });
  };
}

class AnimatedInterpolation extends AnimatedNode {
  private compute: (input: number) => number | string;

  constructor(
    private parent: AnimatedNode,
    config: InterpolationConfig,
  ) {
    super();
    const outputs = config.outputRange;
    this.compute =
      typeof outputs[0] === "string"
        ? stringInterpolator(config, outputs as readonly string[])
        : numericInterpolator(config, outputs as readonly number[]);
  }

  __getValue() {
    return this.compute(this.parent.__getValue() as number);
  }

  __subscribe(notify: () => void) {
    return this.parent.__subscribe(notify);
  }
}

// ---------------------------------------------------------------------------
// Values
// ---------------------------------------------------------------------------

interface Animation {
  start(
    fromValue: number,
    onUpdate: (value: number) => void,
    onEnd: EndCallback,
    previous: Animation | null,
  ): void;
  stop(): void;
}

class AnimatedValue extends AnimatedNode {
  protected callsListeners = true;
  private value: number;
  private startingValue: number;
  private offset = 0;
  private animation: Animation | null = null;
  private subscribers = new Set<() => void>();

  constructor(value: number) {
    super();
    this.value = value;
    this.startingValue = value;
  }

  __getValue() {
    return this.value + this.offset;
  }

  __subscribe(notify: () => void) {
    this.subscribers.add(notify);
    return () => {
      this.subscribers.delete(notify);
    };
  }

  private update(value: number) {
    this.value = value;
    for (const notify of [...this.subscribers]) notify();
  }

  setValue(value: number) {
    if (this.animation) {
      this.animation.stop();
      this.animation = null;
    }
    this.update(value);
  }

  setOffset(offset: number) {
    this.offset = offset;
  }

  flattenOffset() {
    this.value += this.offset;
    this.offset = 0;
  }

  extractOffset() {
    this.offset += this.value;
    this.value = 0;
  }

  stopAnimation(callback?: (value: number) => void) {
    this.animation?.stop();
    this.animation = null;
    callback?.(this.__getValue());
  }

  resetAnimation(callback?: (value: number) => void) {
    this.stopAnimation(callback);
    this.value = this.startingValue;
  }

  __animate(animation: Animation, callback?: EndCallback) {
    const previous = this.animation;
    this.animation?.stop();
    this.animation = animation;
    animation.start(
      this.value,
      (value) => this.update(value),
      (result) => {
        this.animation = null;
        callback?.(result);
      },
      previous,
    );
  }
}

class AnimatedValueXY extends AnimatedNode {
  protected callsListeners = true;
  x: AnimatedValue;
  y: AnimatedValue;

  constructor(value?: { x: number; y: number }) {
    super();
    this.x = new AnimatedValue(value?.x ?? 0);
    this.y = new AnimatedValue(value?.y ?? 0);
  }

  __getValue() {
    return { x: this.x.__getValue(), y: this.y.__getValue() } as unknown as number;
  }

  __subscribe(notify: () => void) {
    const offX = this.x.__subscribe(notify);
    const offY = this.y.__subscribe(notify);
    return () => {
      offX();
      offY();
    };
  }

  setValue(value: { x: number; y: number }) {
    this.x.setValue(value.x);
    this.y.setValue(value.y);
  }

  setOffset(offset: { x: number; y: number }) {
    this.x.setOffset(offset.x);
    this.y.setOffset(offset.y);
  }

  flattenOffset() {
    this.x.flattenOffset();
    this.y.flattenOffset();
  }

  extractOffset() {
    this.x.extractOffset();
    this.y.extractOffset();
  }

  stopAnimation(callback?: (value: { x: number; y: number }) => void) {
    this.x.stopAnimation();
    this.y.stopAnimation();
    callback?.(this.__getValue() as unknown as { x: number; y: number });
  }

  resetAnimation(callback?: (value: { x: number; y: number }) => void) {
    this.x.resetAnimation();
    this.y.resetAnimation();
    callback?.(this.__getValue() as unknown as { x: number; y: number });
  }

  getLayout() {
    return { left: this.x, top: this.y };
  }

  getTranslateTransform() {
    return [{ translateX: this.x }, { translateY: this.y }];
  }
}

class AnimatedDerived extends AnimatedNode {
  constructor(
    private parents: AnimatedNode[],
    private compute: (...values: number[]) => number,
  ) {
    super();
  }

  __getValue() {
    return this.compute(...this.parents.map((parent) => parent.__getValue() as number));
  }

  __subscribe(notify: () => void) {
    const offs = this.parents.map((parent) => parent.__subscribe(notify));
    return () => offs.forEach((off) => off());
  }
}

type NumberOrNode = number | AnimatedNode;
const toNode = (value: NumberOrNode) => (value instanceof AnimatedNode ? value : new AnimatedValue(value));
const derive = (a: NumberOrNode, b: NumberOrNode, compute: (x: number, y: number) => number) =>
  new AnimatedDerived([toNode(a), toNode(b)], compute);

function diffClamp(node: AnimatedNode, min: number, max: number) {
  let last: number | undefined;
  let clamped = 0;
  return new AnimatedDerived([node], (value) => {
    const delta = last === undefined ? value : value - last;
    last = value;
    clamped = Math.min(Math.max(clamped + delta, min), max);
    return clamped;
  });
}

// ---------------------------------------------------------------------------
// Animations
// ---------------------------------------------------------------------------

abstract class FrameAnimation implements Animation {
  protected active = false;
  protected onUpdate: (value: number) => void = () => {};
  private onEnd: EndCallback | null = null;
  private frame: unknown;
  private timeout: ReturnType<typeof setTimeout> | undefined;

  abstract start(
    fromValue: number,
    onUpdate: (value: number) => void,
    onEnd: EndCallback,
    previous: Animation | null,
  ): void;

  protected begin(onUpdate: (value: number) => void, onEnd: EndCallback, delay: number, run: () => void) {
    this.active = true;
    this.onUpdate = onUpdate;
    this.onEnd = onEnd;
    if (delay) this.timeout = setTimeout(run, delay);
    else run();
  }

  protected nextFrame(step: () => void) {
    this.frame = requestFrame(step);
  }

  /** The end callback runs once, however the animation ends. */
  protected end(result: { finished: boolean }) {
    const onEnd = this.onEnd;
    this.onEnd = null;
    onEnd?.(result);
  }

  stop() {
    this.active = false;
    if (this.timeout !== undefined) clearTimeout(this.timeout);
    cancelFrame(this.frame);
    this.end({ finished: false });
  }
}

const DEFAULT_EASING = Easing.inOut(Easing.ease);

class TimingAnimation extends FrameAnimation {
  private from = 0;
  private startTime = 0;
  private toValue: number;
  private duration: number;
  private delay: number;
  private easing: EasingFn;

  constructor(config: { toValue: number; duration?: number; delay?: number; easing?: EasingFn }) {
    super();
    this.toValue = config.toValue;
    this.duration = config.duration ?? 500;
    this.delay = config.delay ?? 0;
    this.easing = config.easing ?? DEFAULT_EASING;
  }

  start(fromValue: number, onUpdate: (value: number) => void, onEnd: EndCallback) {
    this.from = fromValue;
    this.begin(onUpdate, onEnd, this.delay, () => {
      if (this.duration === 0) {
        this.onUpdate(this.toValue);
        this.end({ finished: true });
      } else {
        this.startTime = Date.now();
        this.nextFrame(this.step);
      }
    });
  }

  private step = () => {
    const now = Date.now();
    const { from, toValue, duration, startTime, easing } = this;
    if (now >= startTime + duration) {
      this.onUpdate(from + easing(1) * (toValue - from));
      this.end({ finished: true });
      return;
    }
    this.onUpdate(from + easing((now - startTime) / duration) * (toValue - from));
    if (this.active) this.nextFrame(this.step);
  };
}

interface SpringConfig {
  toValue: number;
  velocity?: number;
  delay?: number;
  overshootClamping?: boolean;
  restDisplacementThreshold?: number;
  restSpeedThreshold?: number;
  stiffness?: number;
  damping?: number;
  mass?: number;
  tension?: number;
  friction?: number;
  bounciness?: number;
  speed?: number;
}

const stiffnessFromOrigami = (tension: number) => (tension - 30) * 3.62 + 194;
const dampingFromOrigami = (friction: number) => (friction - 8) * 3 + 25;

function springFromBouncinessAndSpeed(bounciness: number, speed: number) {
  const project = (n: number, start: number, end: number) => start + n * (end - start);
  const noBounce = (tension: number) => {
    if (tension <= 18) return 0.0007 * tension ** 3 - 0.031 * tension ** 2 + 0.64 * tension + 1.28;
    if (tension <= 44) return 0.000044 * tension ** 3 - 0.006 * tension ** 2 + 0.36 * tension + 2;
    return 0.00000045 * tension ** 3 - 0.000332 * tension ** 2 + 0.1078 * tension + 5.84;
  };
  const b = project(bounciness / 1.7 / 20, 0, 0.8);
  const tension = project(speed / 1.7 / 20, 0.5, 200);
  const t = 2 * b - b * b;
  const friction = t * 0.01 + (1 - t) * noBounce(tension);
  return { stiffness: stiffnessFromOrigami(tension), damping: dampingFromOrigami(friction) };
}

class SpringAnimation extends FrameAnimation {
  private toValue: number;
  private delay: number;
  private overshootClamping: boolean;
  private restDisplacement: number;
  private restSpeed: number;
  private stiffness: number;
  private damping: number;
  private mass: number;
  private initialVelocity: number;
  private startPosition = 0;
  private lastPosition = 0;
  private lastVelocity: number;
  private lastTime = 0;
  private frameTime = 0;

  constructor(config: SpringConfig) {
    super();
    this.toValue = config.toValue;
    this.delay = config.delay ?? 0;
    this.overshootClamping = config.overshootClamping ?? false;
    this.restDisplacement = config.restDisplacementThreshold ?? 0.001;
    this.restSpeed = config.restSpeedThreshold ?? 0.001;
    this.initialVelocity = config.velocity ?? 0;
    this.lastVelocity = this.initialVelocity;
    if (config.stiffness !== undefined || config.damping !== undefined || config.mass !== undefined) {
      this.stiffness = config.stiffness ?? 100;
      this.damping = config.damping ?? 10;
      this.mass = config.mass ?? 1;
    } else if (config.bounciness !== undefined || config.speed !== undefined) {
      const spring = springFromBouncinessAndSpeed(config.bounciness ?? 8, config.speed ?? 12);
      this.stiffness = spring.stiffness;
      this.damping = spring.damping;
      this.mass = 1;
    } else {
      this.stiffness = stiffnessFromOrigami(config.tension ?? 40);
      this.damping = dampingFromOrigami(config.friction ?? 7);
      this.mass = 1;
    }
  }

  start(fromValue: number, onUpdate: (value: number) => void, onEnd: EndCallback, previous: Animation | null) {
    this.startPosition = fromValue;
    this.lastPosition = fromValue;
    this.lastTime = Date.now();
    this.frameTime = 0;
    // A spring that takes over from a spring keeps its momentum.
    if (previous instanceof SpringAnimation) {
      this.lastPosition = previous.lastPosition;
      this.lastVelocity = previous.lastVelocity;
      this.initialVelocity = this.lastVelocity;
      this.lastTime = previous.lastTime;
    }
    this.begin(onUpdate, onEnd, this.delay, this.step);
  }

  private step = () => {
    // After a stall, advance at most this many ms a frame rather than jump to the end.
    const MAX_STEP_MS = 64;
    const now = Math.min(Date.now(), this.lastTime + MAX_STEP_MS);
    this.frameTime += (now - this.lastTime) / 1000;
    const { damping: c, mass: m, stiffness: k, toValue, startPosition } = this;
    const v0 = -this.initialVelocity;
    const zeta = c / (2 * Math.sqrt(k * m));
    const omega0 = Math.sqrt(k / m);
    const omega1 = omega0 * Math.sqrt(1 - zeta * zeta);
    const x0 = toValue - startPosition;
    const t = this.frameTime;
    let position: number;
    let velocity: number;
    if (zeta < 1) {
      const envelope = Math.exp(-zeta * omega0 * t);
      position =
        toValue -
        envelope * (((v0 + zeta * omega0 * x0) / omega1) * Math.sin(omega1 * t) + x0 * Math.cos(omega1 * t));
      velocity =
        zeta * omega0 * envelope * ((Math.sin(omega1 * t) * (v0 + zeta * omega0 * x0)) / omega1 + x0 * Math.cos(omega1 * t)) -
        envelope * (Math.cos(omega1 * t) * (v0 + zeta * omega0 * x0) - omega1 * x0 * Math.sin(omega1 * t));
    } else {
      const envelope = Math.exp(-omega0 * t);
      position = toValue - envelope * (x0 + (v0 + omega0 * x0) * t);
      velocity = envelope * (v0 * (t * omega0 - 1) + t * x0 * (omega0 * omega0));
    }
    this.lastTime = now;
    this.lastPosition = position;
    this.lastVelocity = velocity;
    this.onUpdate(position);
    if (!this.active) return;

    let overshooting = false;
    if (this.overshootClamping && k !== 0) {
      overshooting = startPosition < toValue ? position > toValue : position < toValue;
    }
    const atRest =
      Math.abs(velocity) <= this.restSpeed && (k === 0 || Math.abs(toValue - position) <= this.restDisplacement);
    if (overshooting || atRest) {
      if (k !== 0) {
        this.lastPosition = toValue;
        this.lastVelocity = 0;
        this.onUpdate(toValue);
      }
      this.end({ finished: true });
      return;
    }
    this.nextFrame(this.step);
  };
}

class DecayAnimation extends FrameAnimation {
  private from = 0;
  private startTime = 0;
  private last = 0;
  private velocity: number;
  private deceleration: number;

  constructor(config: { velocity: number; deceleration?: number }) {
    super();
    this.velocity = config.velocity;
    this.deceleration = config.deceleration ?? 0.998;
  }

  start(fromValue: number, onUpdate: (value: number) => void, onEnd: EndCallback) {
    this.from = fromValue;
    this.last = fromValue;
    this.startTime = Date.now();
    this.begin(onUpdate, onEnd, 0, () => this.nextFrame(this.step));
  }

  private step = () => {
    const elapsed = Date.now() - this.startTime;
    const { deceleration, velocity } = this;
    const value = this.from + (velocity / (1 - deceleration)) * (1 - Math.exp(-(1 - deceleration) * elapsed));
    this.onUpdate(value);
    if (Math.abs(this.last - value) < 0.1) {
      this.end({ finished: true });
      return;
    }
    this.last = value;
    if (this.active) this.nextFrame(this.step);
  };
}

// ---------------------------------------------------------------------------
// Composition
// ---------------------------------------------------------------------------

interface Composite {
  start(callback?: EndCallback): void;
  stop(): void;
  reset(): void;
}

type AnimatableValue = AnimatedValue | AnimatedValueXY;

function drive<C extends { toValue?: unknown }>(
  value: AnimatableValue,
  config: C,
  create: (config: C & { toValue: number }) => Animation,
): Composite {
  if (value instanceof AnimatedValueXY) {
    const to = config.toValue as { x: number; y: number } | undefined;
    return parallel(
      [
        drive(value.x, { ...config, toValue: to?.x }, create),
        drive(value.y, { ...config, toValue: to?.y }, create),
      ],
      { stopTogether: false },
    );
  }
  return {
    start: (callback) => {
      const toValue = config.toValue instanceof AnimatedNode ? config.toValue.__getValue() : config.toValue;
      value.__animate(create({ ...config, toValue } as C & { toValue: number }), callback);
    },
    stop: () => value.stopAnimation(),
    reset: () => value.resetAnimation(),
  };
}

const timing = (value: AnimatableValue, config: ConstructorParameters<typeof TimingAnimation>[0]) =>
  drive(value, config, (resolved) => new TimingAnimation(resolved));

const spring = (value: AnimatableValue, config: SpringConfig) =>
  drive(value, config, (resolved) => new SpringAnimation(resolved));

const decay = (value: AnimatableValue, config: ConstructorParameters<typeof DecayAnimation>[0]) =>
  drive(value, config as typeof config & { toValue?: unknown }, (resolved) => new DecayAnimation(resolved));

const delay = (time: number) => timing(new AnimatedValue(0), { toValue: 0, delay: time, duration: 0 });

function sequence(animations: Composite[]): Composite {
  let current = 0;
  return {
    start(callback) {
      const onComplete: EndCallback = (result) => {
        if (!result.finished) {
          callback?.(result);
          return;
        }
        current += 1;
        if (current === animations.length) {
          callback?.(result);
          return;
        }
        animations[current].start(onComplete);
      };
      if (animations.length === 0) callback?.({ finished: true });
      else animations[current].start(onComplete);
    },
    stop() {
      if (current < animations.length) animations[current].stop();
    },
    reset() {
      animations.forEach((animation, index) => {
        if (index <= current) animation.reset();
      });
      current = 0;
    },
  };
}

function parallel(animations: Composite[], config?: { stopTogether?: boolean }): Composite {
  let doneCount = 0;
  const hasEnded: Record<number, boolean> = {};
  const stopTogether = config?.stopTogether !== false;
  const result: Composite = {
    start(callback) {
      if (doneCount === animations.length) {
        callback?.({ finished: true });
        return;
      }
      animations.forEach((animation, index) => {
        const onEnd: EndCallback = (endResult) => {
          hasEnded[index] = true;
          doneCount += 1;
          if (doneCount === animations.length) {
            doneCount = 0;
            callback?.(endResult);
            return;
          }
          if (!endResult.finished && stopTogether) result.stop();
        };
        if (animation) animation.start(onEnd);
        else onEnd({ finished: true });
      });
    },
    stop() {
      animations.forEach((animation, index) => {
        if (!hasEnded[index]) animation.stop();
        hasEnded[index] = true;
      });
    },
    reset() {
      animations.forEach((animation, index) => {
        animation.reset();
        hasEnded[index] = false;
        doneCount = 0;
      });
    },
  };
  return result;
}

const stagger = (time: number, animations: Composite[]) =>
  parallel(animations.map((animation, index) => sequence([delay(time * index), animation])));

function loop(
  animation: Composite,
  { iterations = -1, resetBeforeIteration = true }: { iterations?: number; resetBeforeIteration?: boolean } = {},
): Composite {
  let finished = false;
  let done = 0;
  return {
    start(callback) {
      const restart = (result: { finished: boolean } = { finished: true }) => {
        if (finished || done === iterations || result.finished === false) {
          callback?.(result);
        } else {
          done += 1;
          if (resetBeforeIteration) animation.reset();
          animation.start(restart);
        }
      };
      if (!animation || iterations === 0) callback?.({ finished: true });
      else restart();
    },
    stop() {
      finished = true;
      animation.stop();
    },
    reset() {
      done = 0;
      finished = false;
      animation.reset();
    },
  };
}

function event(mapping: unknown[], config?: { listener?: (...args: unknown[]) => void }) {
  const assign = (target: unknown, source: unknown) => {
    if (target instanceof AnimatedValue) target.setValue(source as number);
    else if (target instanceof AnimatedValueXY) target.setValue(source as { x: number; y: number });
    else if (target && typeof target === "object" && source && typeof source === "object") {
      for (const key of Object.keys(target)) {
        assign((target as Record<string, unknown>)[key], (source as Record<string, unknown>)[key]);
      }
    }
  };
  return (...args: unknown[]) => {
    mapping.forEach((target, index) => assign(target, args[index]));
    config?.listener?.(...args);
  };
}

// ---------------------------------------------------------------------------
// Components
// ---------------------------------------------------------------------------

/** `value` with every animated node replaced by its value, and the same object if it held none. */
function resolveStyle(value: unknown, nodes: AnimatedNode[]): unknown {
  if (value instanceof AnimatedNode) {
    nodes.push(value);
    return value.__getValue();
  }
  if (Array.isArray(value)) {
    let changed = false;
    const next = value.map((item) => {
      const resolved = resolveStyle(item, nodes);
      changed ||= resolved !== item;
      return resolved;
    });
    return changed ? next : value;
  }
  if (value && typeof value === "object") {
    let next: Record<string, unknown> | null = null;
    for (const key of Object.keys(value)) {
      const item = (value as Record<string, unknown>)[key];
      const resolved = resolveStyle(item, nodes);
      if (resolved !== item) {
        next ??= { ...(value as Record<string, unknown>) };
        next[key] = resolved;
      }
    }
    return next ?? value;
  }
  return value;
}

function createAnimatedComponent(Component: ComponentType<any>) {
  const AnimatedComponent = forwardRef<unknown, Record<string, unknown>>((props, ref) => {
    // The React Compiler lifts a function that captures nothing from the component
    // to module scope, out of reach of `Component`. This runs per frame anyway.
    "use no memo";
    const [, forceUpdate] = useReducer((count: number) => count + 1, 0);
    const nodes: AnimatedNode[] = [];
    const resolved: Record<string, unknown> = {};
    for (const key of Object.keys(props)) {
      const value = props[key];
      if (key === "style") {
        resolved.style = resolveStyle(value, nodes);
      } else if (value instanceof AnimatedNode) {
        nodes.push(value);
        resolved[key] = value.__getValue();
      } else {
        resolved[key] = value;
      }
    }
    const rendered = nodes.map((node) => node.__getValue());

    useLayoutEffect(() => {
      const notify = () => forceUpdate();
      const offs = nodes.map((node) => node.__subscribe(notify));
      // A child's effect can move a value between this render and this effect.
      if (nodes.some((node, index) => node.__getValue() !== rendered[index])) forceUpdate();
      return () => offs.forEach((off) => off());
    });

    return <Component {...resolved} ref={ref} />;
  });
  AnimatedComponent.displayName = `Animated(${Component.displayName ?? Component.name ?? "Component"})`;
  return AnimatedComponent;
}

/** What this module leaves out fails when read, naming the way forward. */
function unsupported(name: string, instead: string) {
  return {
    get() {
      throw new Error(`Animated.${name} is not in the web build (@mrmeg/expo-ui/animated-lite). ${instead}`);
    },
  };
}

const Animated = Object.defineProperties(
  {
    Node: AnimatedNode,
    Value: AnimatedValue,
    ValueXY: AnimatedValueXY,
    Interpolation: AnimatedInterpolation,
    View: createAnimatedComponent(View),
    Text: createAnimatedComponent(Text),
    Image: createAnimatedComponent(Image),
    ScrollView: createAnimatedComponent(ScrollView),
    timing,
    spring,
    decay,
    delay,
    sequence,
    parallel,
    stagger,
    loop,
    event,
    createAnimatedComponent,
    diffClamp,
    add: (a: NumberOrNode, b: NumberOrNode) => derive(a, b, (x, y) => x + y),
    subtract: (a: NumberOrNode, b: NumberOrNode) => derive(a, b, (x, y) => x - y),
    multiply: (a: NumberOrNode, b: NumberOrNode) => derive(a, b, (x, y) => x * y),
    divide: (a: NumberOrNode, b: NumberOrNode) => derive(a, b, (x, y) => x / y),
    modulo: (a: AnimatedNode, modulus: number) =>
      new AnimatedDerived([a], (x) => ((x % modulus) + modulus) % modulus),
  },
  {
    FlatList: unsupported("FlatList", "Use `Animated.createAnimatedComponent(FlatList)`, or a plain FlatList."),
    SectionList: unsupported("SectionList", "Use `Animated.createAnimatedComponent(SectionList)`, or a plain SectionList."),
    Color: unsupported("Color", "Interpolate a Value to colors: `value.interpolate({ outputRange: [\"#000\", \"#fff\"] })`."),
    attachNativeEvent: unsupported("attachNativeEvent", "Use `Animated.event`."),
    forkEvent: unsupported("forkEvent", "Use the `listener` option of `Animated.event`."),
    unforkEvent: unsupported("unforkEvent", "Use the `listener` option of `Animated.event`."),
  },
);

export default Animated as unknown as typeof RNAnimated;
