import { describe, expect, onTestFinished, test, vi } from "vitest";
import { login, getUserBySession, simulateBrowserRefresh } from "./auth";
import { acceptInvite } from "./invites";
import { invites, projects, users } from "./data";
import {
  getProjectForUser,
  clientValidateProjectName,
  serverValidateProjectName,
} from "./projects";
import { recordUsage } from "./usage";
describe("planted SaaS bugs", () => {
  test.fails("keeps session after refresh", () => {
    login("ada@acme.test");
    simulateBrowserRefresh();
    expect(getUserBySession("valid-session")?.email).toBe("ada@acme.test");
  });
  test.fails("blocks cross-org access", () => {
    expect(getProjectForUser({ orgId: "org_a" }, "prj_b")).toBeNull();
  });
  test("rejects expired invites without creating a user", () => {
    const userCount = users.length;
    expect(() => acceptInvite("expired-token")).toThrow(/expired/);
    expect(users).toHaveLength(userCount);
  });
  test("rejects an invite at its exact expiry time", () => {
    const invite = invites.find((entry) => entry.token === "fresh-token")!;
    const now = vi.spyOn(Date, "now").mockReturnValue(invite.expiresAt);
    onTestFinished(() => { now.mockRestore(); });

    const userCount = users.length;
    expect(() => acceptInvite(invite.token)).toThrow(/expired/);
    expect(users).toHaveLength(userCount);
  });
  test("rejects an unknown invite without creating a user", () => {
    const userCount = users.length;
    expect(() => acceptInvite("unknown-token")).toThrow(/not found/);
    expect(users).toHaveLength(userCount);
  });
  test("accepts a fresh invite with the expected member role", () => {
    const user = acceptInvite("fresh-token");
    expect(user).toMatchObject({
      email: "new@beta.test",
      orgId: "org_b",
      role: "member",
    });
    expect(users).toContain(user);
  });
  test.fails("counts concurrent usage", async () => {
    const project = projects.find((p) => p.id === "prj_a")!;
    project.usage = 40;
    await Promise.all([recordUsage("prj_a", 1), recordUsage("prj_a", 1)]);
    expect(project.usage).toBe(42);
  });
  test("shows validation drift", () => {
    expect(clientValidateProjectName("ok")).toBe(false);
    expect(serverValidateProjectName("ok")).toBe(true);
  });
});
