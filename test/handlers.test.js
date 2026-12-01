import { afterEach, beforeEach, expect, jest, test } from "@jest/globals";
import { registerHandlers } from "../src/handlers.js";
import { ApplicationStore } from "../src/storage.js";

let store;
let middleware;

beforeEach(() => {
  store = new ApplicationStore(":memory:");
  const bot = {
    use: (handler) => { middleware = handler; },
    on: jest.fn(),
    command: jest.fn(),
    action: jest.fn(),
    catch: jest.fn(),
    api: {},
  };
  registerHandlers(bot, store, 456);
});

afterEach(() => store.close());

function messageContext(messageId) {
  return { user: { user_id: 123 }, message: { body: { mid: messageId } } };
}

test("пропускает повторное событие", async () => {
  const next = jest.fn();

  await middleware(messageContext("same-message"), next);
  await middleware(messageContext("same-message"), next);

  expect(next).toHaveBeenCalledTimes(1);
});

test("обрабатывает события одного пользователя последовательно", async () => {
  const order = [];
  const first = async () => {
    order.push("первое началось");
    await new Promise((resolve) => setImmediate(resolve));
    order.push("первое завершилось");
  };
  const second = async () => { order.push("второе началось"); };

  await Promise.all([
    middleware(messageContext("first"), first),
    middleware(messageContext("second"), second),
  ]);

  expect(order).toEqual(["первое началось", "первое завершилось", "второе началось"]);
});
