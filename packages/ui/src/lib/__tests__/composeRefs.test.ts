import { createRef } from "react";
import { composeRefs } from "../composeRefs";

it("sets every ref, and clears them with null when none returns a cleanup", () => {
  const object = createRef<string>();
  const callback = jest.fn();
  const ref = composeRefs<string>(object, undefined, callback);

  expect(ref("node")).toBeUndefined();
  expect(object.current).toBe("node");
  ref(null);
  expect(object.current).toBeNull();
  expect(callback.mock.calls).toEqual([["node"], [null]]);
});

it("runs a callback ref's cleanup on detach, and clears the others", () => {
  const object = createRef<string>();
  const cleanup = jest.fn();
  const withCleanup = jest.fn(() => cleanup);
  const plain = jest.fn();

  const detach = composeRefs<string>(object, withCleanup, plain)("node") as () => void;
  detach();

  expect(cleanup).toHaveBeenCalledTimes(1);
  expect(withCleanup).toHaveBeenCalledTimes(1);
  expect(object.current).toBeNull();
  expect(plain).toHaveBeenLastCalledWith(null);
});

it("runs the cleanup once when the detach is a call with null, as react-native-web's ref merger does it", () => {
  const cleanup = jest.fn();
  const withCleanup = jest.fn(() => cleanup);
  const plain = jest.fn();
  const ref = composeRefs<string>(withCleanup, plain);

  const detach = ref("node") as () => void;
  ref(null);
  detach();

  expect(cleanup).toHaveBeenCalledTimes(1);
  expect(withCleanup).toHaveBeenCalledTimes(1);
  expect(plain.mock.calls).toEqual([["node"], [null]]);
});
