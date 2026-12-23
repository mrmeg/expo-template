/**
 * `Alert.show` with no `buttons`: its one button is the app's translation of
 * `alert.ok`, read when the alert is shown.
 */
import { Alert as RNAlert } from "react-native";
import { Alert } from "../Alert";
import { configureExpoUiI18n } from "../../lib/i18n";

describe("Alert.show default button", () => {
  let alert: jest.SpyInstance;

  beforeEach(() => {
    alert = jest.spyOn(RNAlert, "alert").mockImplementation(() => {});
  });

  afterEach(() => {
    alert.mockRestore();
    configureExpoUiI18n(null);
  });

  it("is OK with no translator", () => {
    Alert.show({ title: "Saved", message: "Your changes are saved." });
    expect(alert).toHaveBeenCalledWith("Saved", "Your changes are saved.", [{ text: "OK" }]);
  });

  it("is the translation of alert.ok, read at the time of the call", () => {
    configureExpoUiI18n((key) => (key === "alert.ok" ? "Aceptar" : key));
    Alert.show({ message: "Guardado" });
    expect(alert).toHaveBeenLastCalledWith("", "Guardado", [{ text: "Aceptar" }]);

    configureExpoUiI18n((key) => (key === "alert.ok" ? "D'accord" : key));
    Alert.show({ message: "Enregistré" });
    expect(alert).toHaveBeenLastCalledWith("", "Enregistré", [{ text: "D'accord" }]);
  });

  it("still shows, in English, when the translator throws", () => {
    configureExpoUiI18n(() => {
      throw new Error("missing key");
    });
    Alert.show({ message: "Saved" });
    expect(alert).toHaveBeenLastCalledWith("", "Saved", [{ text: "OK" }]);
  });

  it("leaves the caller's buttons as given", () => {
    configureExpoUiI18n((key) => (key === "alert.ok" ? "Aceptar" : key));
    const buttons = [{ text: "Cancel", style: "cancel" as const }, { text: "Delete", style: "destructive" as const }];
    Alert.show({ title: "Delete item", message: "This cannot be undone.", buttons });
    expect(alert).toHaveBeenLastCalledWith("Delete item", "This cannot be undone.", buttons);
  });
});
