import { afterEach, beforeEach, expect, jest, test } from "@jest/globals";
import { ApplicationFlow } from "../src/application.js";
import { ApplicationStore } from "../src/storage.js";

let store;
let flow;
let ctx;
let notify;

beforeEach(() => {
  store = new ApplicationStore(":memory:");
  notify = jest.fn().mockResolvedValue(undefined);
  flow = new ApplicationFlow(store, notify);
  ctx = {
    user: { user_id: 123 },
    message: { body: { text: "" } },
    reply: jest.fn().mockResolvedValue(undefined),
  };
});

afterEach(() => {
  store.close();
  jest.restoreAllMocks();
});

async function sendMessage(text) {
  ctx.message.body.text = text;
  await flow.message(ctx);
}

async function fillApplication() {
  await flow.start(ctx);
  await sendMessage("Тестовый клиент");
  await sendMessage("test@example.invalid");
  await sendMessage("Тестовая запчасть");
}

test("отправляет заявку и удаляет её после доставки", async () => {
  await fillApplication();

  expect(notify).toHaveBeenCalledTimes(1);
  expect(notify).toHaveBeenCalledWith(expect.stringContaining("Тестовая запчасть"));
  expect(store.get(123)).toBeUndefined();

  await flow.deliver(ctx);

  expect(notify).toHaveBeenCalledTimes(1);
});

test("сохраняет заявку при ошибке и повторяет то же уведомление", async () => {
  jest.spyOn(console, "error").mockImplementation(() => {});
  notify.mockRejectedValueOnce(new Error("Ошибка сети"));

  await fillApplication();

  expect(store.get(123).step).toBe("pending");
  const firstNotification = notify.mock.calls[0][0];

  await flow.deliver(ctx);

  expect(notify).toHaveBeenCalledTimes(2);
  expect(notify).toHaveBeenLastCalledWith(firstNotification);
  expect(store.get(123)).toBeUndefined();
});

test("не восстанавливает доставленную заявку при ошибке ответа клиенту", async () => {
  await flow.start(ctx);
  await sendMessage("Тестовый клиент");
  await sendMessage("test@example.invalid");
  ctx.reply.mockRejectedValueOnce(new Error("Ошибка ответа"));

  await expect(sendMessage("Тестовая запчасть")).rejects.toThrow("Ошибка ответа");

  expect(notify).toHaveBeenCalledTimes(1);
  expect(store.get(123)).toBeUndefined();
});

test("не принимает слишком длинное имя", async () => {
  await flow.start(ctx);

  await sendMessage("x".repeat(81));

  expect(store.get(123).step).toBe("name");
  expect(notify).not.toHaveBeenCalled();
});

test("повторное начало сохраняет существующий черновик", async () => {
  await flow.start(ctx);
  await sendMessage("Тестовый клиент");
  const draft = store.get(123);

  await flow.start(ctx);

  expect(store.get(123)).toEqual(draft);
});

test("отмена удаляет черновик", async () => {
  await flow.start(ctx);

  await flow.cancel(ctx);

  expect(store.get(123)).toBeUndefined();
});
