import "@/test/mockTheme";

import React from "react";
import { Linking } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

import { notifyUpdateRequired, resetUpdateRequired } from "@/client/lib/ops/updateRequired";

import { loadUpdateUrl, UpdateRequiredGate } from "../UpdateRequiredGate";

afterEach(() => resetUpdateRequired());

describe("loadUpdateUrl", () => {
  const respond = (status: number, body: unknown) =>
    jest.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify(body), { status }));

  it("reads updateUrl from app.config with the app's platform", async () => {
    const fetch = respond(200, { data: { flags: {}, minimumVersion: "2.0.0", updateUrl: "https://apps.apple.com/app/id1" }, journalId: null });
    expect(await loadUpdateUrl()).toBe("https://apps.apple.com/app/id1");
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe("/api/ops/app.config");
    expect((init!.headers as Record<string, string>)["X-App-Platform"]).toBe("ios");
  });

  it("is null without a link, on a refusal, and when the request fails", async () => {
    respond(200, { data: { flags: {}, minimumVersion: null, updateUrl: null }, journalId: null });
    expect(await loadUpdateUrl()).toBeNull();
    respond(503, { error: { code: "not_configured", message: "No database." } });
    expect(await loadUpdateUrl()).toBeNull();
    jest.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("Network request failed"));
    expect(await loadUpdateUrl()).toBeNull();
  });
});

it("renders nothing until the server refuses this version", async () => {
  const loadUrl = jest.fn(async () => "https://apps.apple.com/app/id1");
  await render(<UpdateRequiredGate loadUrl={loadUrl} />);
  expect(screen.queryByTestId("update-required")).toBeNull();
  expect(loadUrl).not.toHaveBeenCalled();
});

it("covers the app once the client reports update_required, linking to the store URL", async () => {
  const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
  await render(<UpdateRequiredGate loadUrl={async () => "https://apps.apple.com/app/id1"} />);

  await act(async () => notifyUpdateRequired());
  expect(screen.getByTestId("update-required")).toBeTruthy();
  expect(screen.getByText("updateRequired.title")).toBeTruthy();

  await fireEvent.press(await screen.findByText("updateRequired.action"));
  expect(openURL).toHaveBeenCalledWith("https://apps.apple.com/app/id1");
});

it("says to update from the store when app.config has no link", async () => {
  await render(<UpdateRequiredGate loadUrl={async () => null} />);

  await act(async () => notifyUpdateRequired());
  expect(await screen.findByText("updateRequired.descriptionNoLink")).toBeTruthy();
  expect(screen.queryByText("updateRequired.action")).toBeNull();
});
