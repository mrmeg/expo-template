import { fileOf } from "../pageFile";
import { addressesToPrerender } from "../prerender";

describe("prerender", () => {
  it("leaves out pages whose HTML depends on the request, and the router's own", () => {
    const routes = [
      { page: "/(main)/(tabs)/index" },
      { page: "/(main)/(demos)/screen-pricing" },
      { page: "/(main)/(demos)/tasks", loader: "_expo/loaders/tasks.js" },
      { page: "/billing/return" },
      { page: "/_sitemap" },
      { page: "/+not-found" },
    ];
    expect(addressesToPrerender(routes)).toEqual(["/", "/screen-pricing"]);
  });

  it("writes one page per known id, and refuses a route whose ids it does not know", () => {
    expect(addressesToPrerender([{ page: "/(main)/(demos)/components/[id]" }])).toContain("/components/Button");
    expect(() => addressesToPrerender([{ page: "/posts/[id]" }])).toThrow("/posts/[id]");
  });

  it("names files by address", () => {
    expect(fileOf("/")).toBe("index.html");
    expect(fileOf("/components/Button")).toBe("components/Button.html");
  });
});
