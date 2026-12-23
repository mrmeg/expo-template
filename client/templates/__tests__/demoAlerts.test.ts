/**
 * Template demos give feedback inside the page.
 *
 * `window.alert` and `window.confirm` block the page behind a browser dialog,
 * and both Alert helpers end there on web: React Native's needs a web branch,
 * and the kit's `Alert.show` is that branch. A source scan, not a render: Jest
 * runs the native branch, and `bun run init` deletes the folders it prunes.
 */

import fs from "fs";
import path from "path";

const TEMPLATES = path.resolve(__dirname, "..");

const demos = fs
  .readdirSync(TEMPLATES)
  .map((id) => path.join(id, "demo.tsx"))
  .filter((file) => fs.existsSync(path.join(TEMPLATES, file)));

const BROWSER_DIALOG = /\b(?:window|globalThis)\.(?:alert|confirm|prompt)\b|\bAlert\.(?:alert|show|prompt)\b/;

describe("template demos", () => {
  it("matches the calls it bans, and not the kit's AlertDialog", () => {
    expect("window.alert(msg)").toMatch(BROWSER_DIALOG);
    expect("Alert.alert(msg)").toMatch(BROWSER_DIALOG);
    expect("Alert.show({ message })").toMatch(BROWSER_DIALOG);
    expect("<AlertDialog.Header>").not.toMatch(BROWSER_DIALOG);
  });

  it.each(demos.map((file) => [file]))("%s opens no browser dialog", (file) => {
    expect(fs.readFileSync(path.join(TEMPLATES, file), "utf8")).not.toMatch(BROWSER_DIALOG);
  });
});
