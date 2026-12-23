/**
 * The small react-i18next: strings on the first render, a re-render on a language
 * change, and a new `t` so memoized children see it.
 */
import React, { act } from "react";
import { Text } from "react-native";
import { render, screen } from "@testing-library/react-native";

import lite from "../lite/i18next";
import { Trans, initReactI18next, useTranslation, withTranslation } from "../lite/reactI18next";

const resources = {
  en: { translation: { hello: "Hello", scoped: { hi: "Scoped hi" } } },
  es: { translation: { hello: "Hola", scoped: { hi: "Hola scoped" } } },
};

beforeEach(async () => {
  await lite.use(initReactI18next).init({ resources, lng: "en", fallbackLng: "en", interpolation: { escapeValue: false } });
});

function Label() {
  const { t } = useTranslation();
  return <Text>{t("hello")}</Text>;
}

describe("useTranslation", () => {
  it("has the message on the first render", async () => {
    await render(<Label />);
    expect(screen.getByText("Hello")).toBeTruthy();
  });

  it("re-renders on a language change, through a memo", async () => {
    const Memoized = React.memo(({ t }: { t: (key: string) => string }) => <Text>{t("hello")}</Text>);
    function Parent() {
      const { t } = useTranslation();
      return <Memoized t={t as (key: string) => string} />;
    }
    await render(<Parent />);
    expect(screen.getByText("Hello")).toBeTruthy();
    await act(async () => {
      await lite.changeLanguage("es");
    });
    expect(screen.getByText("Hola")).toBeTruthy();
  });

  it("returns both shapes, and a keyPrefix and fixed language work", async () => {
    let captured: ReturnType<typeof useTranslation> | undefined;
    let prefixed = "";
    let fixed = "";
    function Probe() {
      captured = useTranslation();
      prefixed = useTranslation(undefined, { keyPrefix: "scoped" }).t("hi") as string;
      fixed = useTranslation(undefined, { lng: "es" }).t("hello") as string;
      return null;
    }
    await render(<Probe />);
    expect(captured?.[0]).toBe(captured?.t);
    expect(captured?.[1]).toBe(lite);
    expect(captured?.[2]).toBe(true);
    expect(captured?.i18n.language).toBe("en");
    expect(prefixed).toBe("Scoped hi");
    expect(fixed).toBe("Hola");
  });
});

it("what it leaves out fails loudly", () => {
  expect(() => Trans()).toThrow(/not in the web build/);
  expect(() => withTranslation()).toThrow(/not in the web build/);
});
