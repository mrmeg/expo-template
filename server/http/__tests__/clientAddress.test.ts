/**
 * @jest-environment node
 *
 * The client address only the production server sets: read only in a process
 * whose front handler strips the client's copy (`createHandler`).
 */
import {
  CLIENT_ADDRESS_HEADER,
  clientAddressOf,
  resetClientAddressTrust,
  trustClientAddressHeader,
  withClientAddress,
} from "../clientAddress";

const request = (headers: Record<string, string> = {}) => new Request("http://localhost/api/ops/tasks.board", { headers });

afterEach(() => resetClientAddressTrust());

it("is none outside the production server (Expo's dev server, expo serve): a client could set the header there", () => {
  expect(clientAddressOf(request({ [CLIENT_ADDRESS_HEADER]: "6.6.6.6" }))).toBeNull();
});

it("reads the header once the production server has marked the process", () => {
  trustClientAddressHeader();
  expect(clientAddressOf(request({ [CLIENT_ADDRESS_HEADER]: " 198.51.100.7 " }))).toBe("198.51.100.7");
  expect(clientAddressOf(request())).toBeNull();
});

it("replaces the client's copy, and leaves an unknown address unset", () => {
  expect(withClientAddress(request({ [CLIENT_ADDRESS_HEADER]: "6.6.6.6" }), "203.0.113.9").headers.get(CLIENT_ADDRESS_HEADER)).toBe(
    "203.0.113.9",
  );
  expect(withClientAddress(request({ [CLIENT_ADDRESS_HEADER]: "6.6.6.6" }), "unknown").headers.get(CLIENT_ADDRESS_HEADER)).toBeNull();
  expect(withClientAddress(request({ [CLIENT_ADDRESS_HEADER]: "6.6.6.6" }), null).headers.get(CLIENT_ADDRESS_HEADER)).toBeNull();
});
