/** Text put into a server-drawn sign-in field before React takes it over. */
import React from "react";
import { JSDOM } from "jsdom";

const { window } = new JSDOM("<!doctype html><body></body>");
const globals = globalThis as unknown as Record<string, unknown>;
Object.assign(globals, { window, document: window.document, navigator: window.navigator, IS_REACT_ACT_ENVIRONMENT: true });
for (const name of ["Element", "HTMLElement", "Node", "ShadowRoot", "CSSStyleSheet"]) {
  globals[name] = (window as unknown as Record<string, unknown>)[name];
}
globals.getComputedStyle = window.getComputedStyle.bind(window);

jest.mock("react-native", () => ({
  ...jest.requireActual("react-native-web"),
  TurboModuleRegistry: jest.requireActual("react-native").TurboModuleRegistry,
}));
jest.mock("@mrmeg/expo-ui/components/Icon", () => ({ Icon: () => null, registerIcons: () => {} }));

const { act } = require("react") as typeof import("react");
const { hydrateRoot } = require("react-dom/client") as typeof import("react-dom/client");
const { renderToString } = require("react-dom/server") as typeof import("react-dom/server");
const { AuthTextField } = require("../AuthTextField") as typeof import("../AuthTextField");

it("keeps what was typed or filled in before the script ran", () => {
  const field = React.createRef<import("../AuthTextField").AuthTextFieldHandle>();
  const app = <AuthTextField ref={field} label="Email" />;
  const box = window.document.createElement("div");
  window.document.body.append(box);
  box.innerHTML = renderToString(app);
  box.querySelector("input")!.value = "ada@example.com";

  act(() => void hydrateRoot(box, app));

  expect(field.current!.getValue()).toBe("ada@example.com");
  expect(box.querySelector("input")!.value).toBe("ada@example.com");
});
