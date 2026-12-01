import { ApplicationFlow } from "./application.js";
import { registerMenu, showWelcome } from "./menu.js";

export function registerHandlers(bot, store, ownerId) {
  const flow = new ApplicationFlow(store, (text) => bot.api.sendMessageToUser(ownerId, text));
  const queues = new Map();

  // Последовательно обрабатываем события одного пользователя, не блокируя остальных.
  bot.use(async (ctx, next) => {
    const userId = ctx.user?.user_id;
    if (!Number.isSafeInteger(userId) || userId <= 0) return;
    const previous = queues.get(userId) || Promise.resolve();
    const current = previous.catch(() => {}).then(async () => {
      const eventId = ctx.callback?.callback_id
        || (ctx.message?.body?.mid && `message:${ctx.message.body.mid}`);
      if (ctx.callback) {
        try {
          await ctx.answerOnCallback({});
        } catch {
          console.error("Не удалось подтвердить нажатие кнопки.");
        }
      }
      if (eventId && store.hasEvent(eventId)) return;
      // Запоминаем событие до внешних ответов: повтор ответа не должен менять шаг анкеты.
      if (eventId) store.rememberEvent(eventId);
      await next();
    });
    queues.set(userId, current);
    try {
      await current;
    } finally {
      if (queues.get(userId) === current) queues.delete(userId);
    }
  });

  bot.on("bot_started", showWelcome);
  bot.command("start", showWelcome);
  bot.command("cancel", (ctx) => flow.cancel(ctx));
  bot.command("id", (ctx) => ctx.reply(`Ваш ID MAX: ${ctx.user.user_id}`));
  bot.action("request", (ctx) => flow.start(ctx));
  bot.action("cancel", (ctx) => flow.cancel(ctx));
  bot.action("retry", (ctx) => flow.deliver(ctx));
  registerMenu(bot);
  bot.on("message_callback", (ctx) => ctx.reply("Эта кнопка устарела. Откройте меню командой /start."));
  bot.on("message_created", (ctx) => flow.message(ctx));
  bot.catch(async (_error, ctx) => {
    // Не логируем исключение SDK: оно может содержать токен и текст запроса.
    console.error("Не удалось обработать событие MAX.");
    try {
      await ctx.reply("Не удалось выполнить действие. Откройте /start или продолжите заявку через «Оставить заявку».");
    } catch {
      console.error("Не удалось отправить сообщение об ошибке.");
    }
  });
  return async () => {
    await Promise.allSettled([...queues.values()]);
  };
}
