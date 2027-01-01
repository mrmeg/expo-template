/** Android registers for push only through Firebase, whose file the app config names. */
import path from "path";

import appConfigFn from "../app.config";

const ROOT = path.resolve(__dirname, "..");
const config = () => appConfigFn({
  config: {} as never,
  projectRoot: ROOT,
  staticConfigPath: null,
  packageJsonPath: path.join(ROOT, "package.json"),
});

afterEach(() => {
  delete process.env.GOOGLE_SERVICES_JSON;
});

test("GOOGLE_SERVICES_JSON is the Android app's Firebase file, and blank leaves it out", () => {
  process.env.GOOGLE_SERVICES_JSON = "./google-services.json";
  expect(config().android).toMatchObject({ googleServicesFile: "./google-services.json" });
  process.env.GOOGLE_SERVICES_JSON = " ";
  expect(config().android).not.toHaveProperty("googleServicesFile");
});
