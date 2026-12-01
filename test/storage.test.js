import { afterEach, beforeEach, expect, test } from "@jest/globals";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ApplicationStore, DRAFT_TTL } from "../src/storage.js";

let directory;
let databasePath;
let store;

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), "max-bot-test-"));
  databasePath = join(directory, "test.sqlite");
  store = new ApplicationStore(databasePath);
});

afterEach(() => {
  store.close();
  rmSync(directory, { recursive: true });
});

test("восстанавливает черновик и историю событий после перезапуска", () => {
  const draft = { step: "contact", name: "Тестовый клиент" };
  store.set(123, draft);
  store.rememberEvent("message:test");

  store.close();
  store = new ApplicationStore(databasePath);

  expect(store.get(123)).toEqual(draft);
  expect(store.hasEvent("message:test")).toBe(true);
});

test("удаляет черновики и историю событий старше 24 часов", () => {
  store.set(123, { step: "name" });
  store.rememberEvent("message:test");

  store.cleanup(Date.now() + DRAFT_TTL + 1000);

  expect(store.get(123)).toBeUndefined();
  expect(store.hasEvent("message:test")).toBe(false);
});
