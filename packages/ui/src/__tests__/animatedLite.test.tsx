/**
 * The web `Animated` against react-native-web's real one. Each scenario runs on both
 * with the same clock and the same frames, and every value and callback must agree.
 */
import React from "react";
import { renderToString } from "react-dom/server";
import { act, create } from "react-test-renderer";

// Both modules see the web implementation, as in a web bundle. What web lacks (the
// test setup's native modules) still comes from React Native.
jest.mock("react-native", () => {
  const web = jest.requireActual("react-native-web");
  const native = jest.requireActual("react-native");
  return new Proxy(web, { get: (target, key) => (key in target ? target[key] : native[key]) });
});

// Its `Animated` export is `AnimatedMock`, which finishes at once, under NODE_ENV=test.
const vendor = "react-native-web/dist/vendor/react-native/Animated";
const Real = {
  ...jest.requireActual(`${vendor}/AnimatedImplementation`).default,
  View: jest.requireActual(`${vendor}/components/AnimatedView`).default,
  Text: jest.requireActual(`${vendor}/components/AnimatedText`).default,
  Image: jest.requireActual(`${vendor}/components/AnimatedImage`).default,
  ScrollView: jest.requireActual(`${vendor}/components/AnimatedScrollView`).default,
};
const Lite = require("../animatedLite").default;
const implementations: [string, any][] = [["real", Real], ["lite", Lite]];

let now = 0;
let frames = new Map<number, () => void>();
let nextFrame = 1;
const originalNow = Date.now;

beforeEach(() => {
  now = 1_000_000;
  frames = new Map();
  nextFrame = 1;
  jest.useFakeTimers({ doNotFake: ["requestAnimationFrame", "cancelAnimationFrame", "Date"] });
  Date.now = () => now;
  (globalThis as any).requestAnimationFrame = (callback: () => void) => {
    const id = nextFrame++;
    frames.set(id, callback);
    return id;
  };
  (globalThis as any).cancelAnimationFrame = (id: number) => frames.delete(id);
});

afterEach(() => {
  Date.now = originalNow;
  jest.useRealTimers();
});

function advance(ms: number) {
  now += ms;
  jest.advanceTimersByTime(ms);
  const due = [...frames.values()];
  frames.clear();
  for (const frame of due) frame();
}

/** Runs a scenario on an implementation and returns everything observable, frame by frame. */
function trace(Animated: any, scenario: (Animated: any, log: (entry: unknown) => void, advance: (ms: number) => void) => void) {
  now = 1_000_000;
  frames.clear();
  const entries: unknown[] = [];
  scenario(Animated, (entry) => entries.push(entry), advance);
  return entries;
}

function expectSame(scenario: Parameters<typeof trace>[1]) {
  const real = trace(Real, scenario);
  const lite = trace(Lite, scenario);
  expect(real.length).toBeGreaterThan(0);
  expect(lite.length).toBe(real.length);
  real.forEach((entry, index) => {
    const other = lite[index];
    if (typeof entry === "number" && typeof other === "number") {
      if (Number.isNaN(entry)) expect(other).toBeNaN();
      else if (Number.isFinite(entry)) expect(other).toBeCloseTo(entry, 8);
      else expect(other).toBe(entry);
    } else {
      expect(other).toEqual(entry);
    }
  });
}

const run = (ms: number, step: number, advanceBy: (ms: number) => void, after: () => void) => {
  for (let elapsed = 0; elapsed < ms; elapsed += step) {
    advanceBy(step);
    after();
  }
};

describe("timing", () => {
  const config = { toValue: 100, duration: 300, useNativeDriver: false };

  it("follows the default easing and ends on the value", () => {
    expectSame((A, log, step) => {
      const value = new A.Value(10);
      value.addListener(({ value: v }: { value: number }) => log(v));
      A.timing(value, config).start((result: unknown) => log(result));
      run(400, 16, step, () => {});
    });
  });

  it("takes easing, delay and zero duration", () => {
    expectSame((A, log, step) => {
      const a = new A.Value(0);
      a.addListener(({ value }: { value: number }) => log(value));
      A.timing(a, { ...config, easing: (t: number) => t * t, delay: 50 }).start((r: unknown) => log(r));
      run(500, 10, step, () => {});
      const b = new A.Value(5);
      A.timing(b, { toValue: 9, duration: 0, useNativeDriver: false }).start((r: unknown) => log(["zero", r, b.__getValue()]));
      log(b.__getValue());
    });
  });

  it("reports finished: false when stopped, set or replaced", () => {
    expectSame((A, log, step) => {
      const value = new A.Value(0);
      A.timing(value, config).start((r: unknown) => log(["first", r]));
      step(100);
      value.stopAnimation((v: number) => log(["stopped", v]));
      A.timing(value, config).start((r: unknown) => log(["second", r]));
      step(100);
      value.setValue(42);
      log(value.__getValue());
      A.timing(value, config).start((r: unknown) => log(["third", r]));
      step(100);
      A.timing(value, { ...config, toValue: 0 }).start((r: unknown) => log(["fourth", r]));
      run(400, 16, step, () => log(value.__getValue()));
    });
  });

  it("reset goes back to the starting value", () => {
    expectSame((A, log, step) => {
      const value = new A.Value(7);
      const animation = A.timing(value, config);
      animation.start((r: unknown) => log(r));
      step(100);
      animation.reset();
      log(value.__getValue());
    });
  });
});

describe("spring", () => {
  const configs: [string, Record<string, unknown>][] = [
    ["defaults", {}],
    ["stiffness and damping", { stiffness: 300, damping: 20 }],
    ["mass", { stiffness: 120, damping: 14, mass: 2 }],
    ["critically damped", { stiffness: 100, damping: 40 }],
    ["tension and friction", { tension: 80, friction: 5 }],
    ["bounciness and speed", { bounciness: 12, speed: 20 }],
    ["bounciness at high speed", { bounciness: 0, speed: 200 }],
    ["overshoot clamping", { overshootClamping: true }],
    ["velocity", { velocity: 4 }],
    ["rest thresholds", { restDisplacementThreshold: 0.5, restSpeedThreshold: 0.5 }],
    ["delay", { delay: 40 }],
  ];

  it.each(configs)("%s", (_name, config) => {
    expectSame((A, log, step) => {
      const value = new A.Value(0);
      value.addListener(({ value: v }: { value: number }) => log(v));
      A.spring(value, { toValue: 1, useNativeDriver: false, ...config }).start((r: unknown) => log(r));
      run(3000, 16, step, () => {});
    });
  });

  it("keeps its momentum when a spring takes over, and survives a stalled frame", () => {
    expectSame((A, log, step) => {
      const value = new A.Value(0);
      A.spring(value, { toValue: 1, useNativeDriver: false }).start((r: unknown) => log(r));
      run(100, 16, step, () => log(value.__getValue()));
      A.spring(value, { toValue: 0, useNativeDriver: false }).start((r: unknown) => log(r));
      step(500);
      log(value.__getValue());
      run(2000, 16, step, () => log(value.__getValue()));
    });
  });
});

it("decay", () => {
  expectSame((A, log, step) => {
    const value = new A.Value(0);
    A.decay(value, { velocity: 1, useNativeDriver: false }).start((r: unknown) => log(r));
    run(3000, 16, step, () => log(value.__getValue()));
  });
});

describe("composition", () => {
  const timing = (A: any, value: any, toValue: number, duration = 100) =>
    A.timing(value, { toValue, duration, useNativeDriver: false });

  it("sequence, and stopping it", () => {
    expectSame((A, log, step) => {
      const value = new A.Value(0);
      A.sequence([timing(A, value, 1), A.delay(50), timing(A, value, 0)]).start((r: unknown) => log(r));
      run(400, 16, step, () => log(value.__getValue()));
      const stopped = new A.Value(0);
      const sequence = A.sequence([timing(A, stopped, 1), timing(A, stopped, 2)]);
      sequence.start((r: unknown) => log(["stopped", r]));
      step(32);
      sequence.stop();
      log(stopped.__getValue());
      A.sequence([]).start((r: unknown) => log(["empty", r]));
    });
  });

  it("parallel, stopTogether on and off", () => {
    expectSame((A, log, step) => {
      const [a, b] = [new A.Value(0), new A.Value(0)];
      A.parallel([timing(A, a, 1, 100), timing(A, b, 1, 300)]).start((r: unknown) => log(r));
      run(400, 16, step, () => log([a.__getValue(), b.__getValue()]));
      const [c, d] = [new A.Value(0), new A.Value(0)];
      const together = A.parallel([timing(A, c, 1), timing(A, d, 1, 200)]);
      together.start((r: unknown) => log(["together", r]));
      step(16);
      c.stopAnimation();
      run(300, 16, step, () => log([c.__getValue(), d.__getValue()]));
      const [e, f] = [new A.Value(0), new A.Value(0)];
      A.parallel([timing(A, e, 1), timing(A, f, 1, 200)], { stopTogether: false }).start((r: unknown) => log(["apart", r]));
      step(16);
      e.stopAnimation();
      run(300, 16, step, () => log([e.__getValue(), f.__getValue()]));
      A.parallel([]).start((r: unknown) => log(["empty", r]));
    });
  });

  it("stagger", () => {
    expectSame((A, log, step) => {
      const values = [new A.Value(0), new A.Value(0), new A.Value(0)];
      A.stagger(40, values.map((value: any) => timing(A, value, 1))).start((r: unknown) => log(r));
      run(400, 16, step, () => log(values.map((value: any) => value.__getValue())));
    });
  });

  it("loop: counted, endless until stopped, without reset", () => {
    expectSame((A, log, step) => {
      const counted = new A.Value(0);
      A.loop(timing(A, counted, 1), { iterations: 2 }).start((r: unknown) => log(["counted", r]));
      run(400, 16, step, () => log(counted.__getValue()));
      const endless = new A.Value(0);
      const loop = A.loop(A.sequence([timing(A, endless, 1), timing(A, endless, 0)]));
      loop.start((r: unknown) => log(["endless", r]));
      run(700, 16, step, () => log(endless.__getValue()));
      loop.stop();
      log(endless.__getValue());
      const once = new A.Value(0);
      A.loop(timing(A, once, 1), { iterations: 0 }).start((r: unknown) => log(["zero", r]));
      const kept = new A.Value(0);
      A.loop(timing(A, kept, 1), { iterations: 2, resetBeforeIteration: false }).start((r: unknown) => log(["kept", r]));
      run(300, 16, step, () => log(kept.__getValue()));
    });
  });
});

describe("interpolate", () => {
  const inputs = [-100, -1, -0.5, 0, 0.25, 0.5, 0.75, 1, 1.5, 2, 3, 100];
  const configs: [string, any][] = [
    ["two points", { inputRange: [0, 1], outputRange: [0, 100] }],
    ["several points", { inputRange: [-1, 0, 1, 2], outputRange: [10, 0, 40, -5] }],
    ["clamp", { inputRange: [0, 1], outputRange: [0, 100], extrapolate: "clamp" }],
    ["identity", { inputRange: [0, 1], outputRange: [0, 100], extrapolate: "identity" }],
    ["each side", { inputRange: [0, 1], outputRange: [0, 100], extrapolateLeft: "clamp", extrapolateRight: "identity" }],
    ["easing", { inputRange: [0, 1], outputRange: [0, 100], easing: (t: number) => t * t }],
    ["equal outputs", { inputRange: [0, 1], outputRange: [7, 7] }],
    ["infinite input", { inputRange: [-Infinity, 0, Infinity], outputRange: [-5, 0, 5] }],
    ["degrees", { inputRange: [0, 1], outputRange: ["0deg", "180deg"] }],
    ["radians", { inputRange: [0, 1], outputRange: ["0rad", "3.14rad"] }],
    ["percent", { inputRange: [0, 1], outputRange: ["0%", "100%"], extrapolate: "clamp" }],
    ["hex colors", { inputRange: [0, 1], outputRange: ["#000000", "#ffffff"] }],
    ["named colors", { inputRange: [0, 1], outputRange: ["red", "blue"] }],
    ["rgba", { inputRange: [0, 1], outputRange: ["rgba(0, 0, 0, 0)", "rgba(255, 128, 0, 0.5)"] }],
    ["rgb and hsl", { inputRange: [0, 1], outputRange: ["rgb(10, 20, 30)", "hsl(120, 100%, 50%)"] }],
    ["several numbers", { inputRange: [0, 1], outputRange: ["0px 10px", "100px -10px"] }],
  ];

  it.each(configs)("%s", (_name, config) => {
    expectSame((A, log) => {
      const value = new A.Value(0);
      const node = value.interpolate(config);
      for (const input of inputs) {
        value.setValue(input);
        log(node.__getValue());
      }
    });
  });

  it("chains, and tells a listener", () => {
    expectSame((A, log) => {
      const value = new A.Value(0);
      const doubled = value.interpolate({ inputRange: [0, 1], outputRange: [0, 2] });
      const chained = doubled.interpolate({ inputRange: [0, 2], outputRange: ["0deg", "90deg"] });
      const id = chained.addListener(({ value: v }: { value: string }) => log(v));
      value.setValue(0.5);
      chained.removeListener(id);
      value.setValue(1);
      log(chained.__getValue());
    });
  });
});

it("arithmetic, offsets and ValueXY", () => {
  expectSame((A, log) => {
    const a = new A.Value(2);
    const b = new A.Value(4);
    const nodes = [A.add(a, b), A.subtract(a, b), A.multiply(a, b), A.divide(a, b), A.modulo(a, 3), A.add(a, 1)];
    nodes.forEach((node) => log(node.__getValue()));
    a.setValue(-7);
    nodes.forEach((node) => log(node.__getValue()));

    const offset = new A.Value(10);
    offset.setOffset(5);
    log(offset.__getValue());
    offset.flattenOffset();
    log(offset.__getValue());
    offset.extractOffset();
    log(offset.__getValue());

    const xy = new A.ValueXY({ x: 1, y: 2 });
    log(xy.__getValue());
    xy.setValue({ x: 3, y: 4 });
    log([xy.x.__getValue(), xy.y.__getValue()]);
    log(Object.keys(xy.getLayout()));
    log(xy.getTranslateTransform().length);
    xy.stopAnimation((value: unknown) => log(value));
  });
});

it("ValueXY animates both axes", () => {
  expectSame((A, log, step) => {
    const xy = new A.ValueXY({ x: 0, y: 0 });
    A.timing(xy, { toValue: { x: 10, y: 20 }, duration: 100, useNativeDriver: false }).start((r: unknown) => log(r));
    run(200, 16, step, () => log([xy.x.__getValue(), xy.y.__getValue()]));
  });
});

it("event assigns through the mapping and calls the listener", () => {
  expectSame((A, log) => {
    const y = new A.Value(0);
    const handler = A.event([{ nativeEvent: { contentOffset: { y } } }], {
      useNativeDriver: false,
      listener: (event: any) => log(["listener", event.nativeEvent.contentOffset.y]),
    });
    handler({ nativeEvent: { contentOffset: { y: 33 } } });
    log(y.__getValue());
  });
});

describe("components", () => {
  it.each(implementations)("%s: renders the same HTML with resolved values", (_name, A) => {
    const opacity = new A.Value(0.5);
    const html = renderToString(
      <A.View
        style={[
          { opacity, width: 10 },
          { transform: [{ rotate: opacity.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "90deg"] }) }] },
        ]}
        testID="x"
      />,
    );
    expect(html).toContain("opacity:0.5");
    expect(html).toContain("rotate(45deg)");
    expect(html).toContain('data-testid="x"');
  });

  it("matches the real one's markup exactly", () => {
    const markup = (A: any) => {
      const value = new A.Value(0.25);
      return renderToString(
        <A.Text style={{ opacity: value, transform: [{ scale: A.add(value, 1) }] }} numberOfLines={1}>
          Hi
        </A.Text>,
      );
    };
    expect(markup(Lite)).toBe(markup(Real));
  });

  it("re-renders on a change, forwards its ref, and stops listening on unmount", async () => {
    const A = Lite;
    const value = new A.Value(0);
    const seen: unknown[] = [];
    const Probe = React.forwardRef((props: any, ref) => {
      React.useImperativeHandle(ref, () => "handle");
      seen.push(props.style.opacity);
      return null;
    });
    const AnimatedProbe = A.createAnimatedComponent(Probe);
    const ref = React.createRef<unknown>();
    let tree: ReturnType<typeof create>;
    await act(async () => {
      tree = create(<AnimatedProbe ref={ref} style={{ opacity: value }} />);
    });
    expect(ref.current).toBe("handle");
    await act(async () => {
      value.setValue(0.5);
    });
    expect(seen[seen.length - 1]).toBe(0.5);
    const count = seen.length;
    await act(async () => {
      tree.unmount();
    });
    value.setValue(1);
    expect(seen.length).toBe(count);
  });

  it("keeps static styles as they are, so their classes survive", () => {
    const A = Lite;
    const received: unknown[] = [];
    const Probe = (props: any) => {
      received.push(props.style);
      return null;
    };
    const AnimatedProbe = A.createAnimatedComponent(Probe);
    const registered = { $$css: true, color: "r-abc" };
    renderToString(<AnimatedProbe style={[registered, { opacity: new A.Value(1) }]} />);
    expect((received[0] as unknown[])[0]).toBe(registered);
  });

  it("leaves children and other objects alone", () => {
    const A = Lite;
    const child = <React.Fragment />;
    const Probe = (props: any) => {
      expect(props.children).toBe(child);
      return null;
    };
    const AnimatedProbe = A.createAnimatedComponent(Probe);
    renderToString(<AnimatedProbe style={{}}>{child}</AnimatedProbe>);
  });
});

describe("what it leaves out", () => {
  it.each(["FlatList", "SectionList", "Color", "attachNativeEvent", "forkEvent", "unforkEvent"])("%s says so", (name) => {
    expect(() => Lite[name]).toThrow(/not in the web build/);
  });

  it("the API surface callers here use is all present", () => {
    for (const name of ["View", "Text", "Image", "ScrollView", "Value", "ValueXY", "timing", "spring", "decay", "delay", "sequence", "parallel", "stagger", "loop", "event", "createAnimatedComponent", "add", "subtract", "multiply", "divide", "modulo", "diffClamp"]) {
      expect(Lite[name]).toBeDefined();
      expect(Real[name]).toBeDefined();
    }
  });
});
