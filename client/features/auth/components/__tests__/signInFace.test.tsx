/** The face an app has before anyone changes it: the template's own must not ship in it. */
import "@/test/mockTheme";

import { render, screen } from "@testing-library/react-native";

import { SignInLockup } from "../../signInFace";

/** The panel is chosen when the module loads, so each name needs a fresh one. */
const panel = () => {
  let loaded: unknown;
  jest.isolateModules(() => {
    loaded = require("../../signInFace").SignInPanel;
  });
  return loaded;
};

describe("signInFace", () => {
  const name = process.env.EXPO_PUBLIC_APP_NAME;
  afterEach(() => {
    if (name === undefined) delete process.env.EXPO_PUBLIC_APP_NAME;
    else process.env.EXPO_PUBLIC_APP_NAME = name;
  });

  it("shows the template what its account keeps", () => {
    delete process.env.EXPO_PUBLIC_APP_NAME;
    expect(panel()).toBeTruthy();
  });

  it("gives an app with a name that name and no panel", async () => {
    process.env.EXPO_PUBLIC_APP_NAME = "Range Day";
    expect(panel()).toBeNull();
    await render(<SignInLockup />);
    expect(screen.getByText("Range Day")).toBeTruthy();
  });
});
