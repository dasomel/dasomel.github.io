import { expect, test } from "bun:test";
import {
  checkDoc,
  compareVersions,
  latestVersionFor,
  parseBaseline,
} from "../scripts/lib/doc-baseline.mjs";

const doc = (project: string, marker: string) =>
  `---\ntitle: t\nproject: ${project}\n---\n\n# t\n\n${marker}\n\nbody`;

test("parses Korean and English release markers", () => {
  expect(parseBaseline(doc("Narwhal", "> 기준 버전: narwhal v1.5.0 (2026-11-14 릴리스) · 2026-12-11 확인"))).toEqual({
    version: "v1.5.0",
    commit: null,
    checkedAt: "2026-12-11",
  });
  expect(parseBaseline(doc("Narwhal", "> Based on narwhal v1.5.0 (released 2026-11-14) · checked 2026-12-11"))?.version).toBe("v1.5.0");
});

test("parses prefixed portal tags and commit-pinned markers", () => {
  expect(parseBaseline(doc("Narwhal Portal", "> 기준 버전: Narwhal Portal portal/v1.1.43 (2026-12-06, narwhal 저장소 portal/) · 2026-12-11 확인"))?.version).toBe("portal/v1.1.43");
  const pinned = parseBaseline(doc("OpenForge", "> 기준 버전: OpenForge main 5bfb7e5 (2026-12-08) · 2026-12-11 확인"));
  expect(pinned?.version).toBeNull();
  expect(pinned?.commit).toBe("5bfb7e5");
});

test("returns null when a doc has no marker", () => {
  expect(parseBaseline("---\nproject: Site\n---\n\n# About")).toBeNull();
});

test("picks the latest tag of the right line from repo metadata", () => {
  const narwhal = { latestRelease: { tag: "portal/v1.1.43" }, latestTag: { name: "v1.5.0" } };
  expect(latestVersionFor(narwhal, "")).toBe("v1.5.0");
  expect(latestVersionFor(narwhal, "portal/")).toBe("portal/v1.1.43");
  // Kube-Ready-Box: the release wins over a non-release box tag.
  expect(latestVersionFor({ latestRelease: { tag: "v0.3.8" }, latestTag: { name: "v1.1.0" } }, "")).toBe("v0.3.8");
  expect(latestVersionFor({}, "")).toBeNull();
});

test("compares semver numerically, ignoring tag prefixes", () => {
  expect(compareVersions("v0.3.2", "v0.10.0")).toBe(-1);
  expect(compareVersions("portal/v1.1.43", "portal/v1.1.43")).toBe(0);
  expect(compareVersions("v1.6.0", "v1.5.9")).toBe(1);
});

test("flags a doc whose baseline is older than the latest release", () => {
  const repoMeta = { "dasomel/ldapium": { latestRelease: { tag: "v0.4.0" } } };
  const source = doc("ldapium", "> 기준 버전: ldapium v0.3.2 (2026-11-13 릴리스) · 2026-12-11 확인");
  expect(checkDoc({ file: "ldapium-overview.md", source, repoMeta })).toMatchObject({
    status: "stale",
    baseline: "v0.3.2",
    latest: "v0.4.0",
  });
  const current = { "dasomel/ldapium": { latestRelease: { tag: "v0.3.2" } } };
  expect(checkDoc({ file: "ldapium-overview.md", source, repoMeta: current }).status).toBe("current");
});
