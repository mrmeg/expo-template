/** @jest-environment node */
import { getTemplateMediaConfig } from "../../server/media/config";
import { compareObjects, parseOwners, planMoves } from "../migrate-media-owners";

const plan = (keys: string[], csv: string) => planMoves(getTemplateMediaConfig(), keys, parseOwners(csv));

describe("media:migrate", () => {
  it("moves a claimed file under its owner, and a thumbnail with its video", () => {
    expect(plan(["videos/v.mp4", "thumbnails/v.jpg", "users/avatars/a.png"], "key,userId\nvideos/v.mp4,u1\nusers/avatars/a.png,u2").moves).toEqual([
      { from: "videos/v.mp4", to: "videos/u1/v.mp4" },
      { from: "thumbnails/v.jpg", to: "thumbnails/u1/v.jpg" },
      { from: "users/avatars/a.png", to: "users/avatars/u2/a.png" },
    ]);
  });

  it("never guesses an owner, or picks between two", () => {
    const result = plan(["uploads/a.jpg", "uploads/b.jpg"], "uploads/b.jpg,u1\nuploads/b.jpg,u2");
    expect(result).toEqual({ moves: [], unclaimed: ["uploads/a.jpg"], disputed: ["uploads/b.jpg"] });
  });

  it("does not let a claim take a file out of someone's directory", () => {
    const result = plan(["uploads/u1/a.jpg"], "uploads/u1/a.jpg,u2");
    expect(result).toEqual({ moves: [], unclaimed: [], disputed: ["uploads/u1/a.jpg"] });
  });

  it("gives no thumbnail to either of two videos with one id", () => {
    const result = plan(["thumbnails/v.jpg"], "videos/v.mp4,u1\nuploads/v.mov,u2");
    expect(result.disputed).toEqual(["thumbnails/v.jpg"]);
  });

  it("leaves what is already in place", () => {
    expect(plan(["uploads/u1/a.jpg"], "uploads/u1/a.jpg,u1").moves).toEqual([]);
  });

  it.each(["uploads/a.jpg", "uploads/a.jpg,../u2", "../a.jpg,u1"])("refuses a bad line: %s", (line) => {
    expect(() => parseOwners(line)).toThrow(/Line 1/);
  });

  it("reads the bytes rather than trust a multipart upload's size", () => {
    expect(compareObjects({ size: "9", etag: '"a"' }, { size: "9", etag: '"a"' })).toBe("same");
    expect(compareObjects({ size: "9", etag: '"a"' }, { size: "9", etag: '"b"' })).toBe("different");
    expect(compareObjects({ size: "9", etag: '"a-2"' }, { size: "9", etag: '"b"' })).toBe("read");
  });

  it("still maps a thumbnail once its original is gone", () => {
    expect(plan(["thumbnails/u1/v.jpg"], "videos/v.mp4,u1").moves).toContainEqual({ from: "thumbnails/v.jpg", to: "thumbnails/u1/v.jpg" });
  });
});
