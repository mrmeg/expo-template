import React, { Suspense } from "react";
import { Text } from "react-native";
import { render } from "@testing-library/react-native";
import { preloadable } from "../signInScreen";

// With one pass in between, React redraws the server's form: its words flash to
// a spinner and a typed email is lost.
it("draws a screen in the first pass once it is loaded", async () => {
  const { load, Screen } = preloadable(async () => () => <Text>Sign in</Text>);
  await load();
  const waited = jest.fn();
  function Loading() {
    waited();
    return null;
  }
  const { getByText } = await render(
    <Suspense fallback={<Loading />}>
      <Screen />
    </Suspense>,
  );
  getByText("Sign in");
  expect(waited).not.toHaveBeenCalled();
});
