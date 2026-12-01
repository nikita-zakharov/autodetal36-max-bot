import { expect, test } from "@jest/globals";
import { readConfig } from "../src/config.js";

test.each([
  ["нет токена", {}],
  ["отрицательный ID", { BOT_TOKEN: "test", OWNER_ID: "-1" }],
  ["дробный ID", { BOT_TOKEN: "test", OWNER_ID: "1.5" }],
  ["слишком большой ID", { BOT_TOKEN: "test", OWNER_ID: "9007199254740992" }],
])("отклоняет настройки: %s", (_name, env) => {
  expect(() => readConfig(env)).toThrow();
});

test("преобразует корректный OWNER_ID в число", () => {
  const config = readConfig({ BOT_TOKEN: "test", OWNER_ID: "123" });

  expect(config.ownerId).toBe(123);
});
