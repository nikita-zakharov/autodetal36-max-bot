import { randomUUID } from "node:crypto";
import { Keyboard } from "@maxhub/max-bot-api";
import { showMenu } from "./menu.js";

const cancelKeyboard = Keyboard.inlineKeyboard([
  [Keyboard.button.callback("Отменить заявку", "cancel")],
]);
const retryKeyboard = Keyboard.inlineKeyboard([
  [Keyboard.button.callback("Повторить отправку", "retry")],
  [Keyboard.button.callback("Отменить заявку", "cancel")],
]);
const prompts = {
  name: "Шаг 1 из 3. Как к вам обращаться? (До 80 символов)",
  contact: "Шаг 2 из 3. Укажите телефон, email или другой контакт для связи (до 200 символов).",
  description: "Шаг 3 из 3. Укажите запчасть, марку, модель и год автомобиля. Можно добавить VIN или артикул (до 1000 символов).",
};
const limits = { name: 80, contact: 200, description: 1000 };

export class ApplicationFlow {
  constructor(store, notify) {
    this.store = store;
    this.notify = notify;
  }

  async start(ctx) {
    const userId = ctx.user.user_id;
    const existing = this.store.get(userId);
    if (existing) {
      await ctx.reply("У вас уже есть незавершённая заявка.");
      await this.prompt(ctx, existing);
      return;
    }
    const application = { id: randomUUID(), createdAt: new Date().toISOString(), step: "name" };
    this.store.set(userId, application);
    await this.prompt(ctx, application);
  }

  async prompt(ctx, application) {
    await ctx.reply(application.step === "pending"
      ? "Заявка ожидает отправки. Нажмите «Повторить отправку»."
      : prompts[application.step], {
      attachments: [application.step === "pending" ? retryKeyboard : cancelKeyboard],
    });
  }

  async cancel(ctx) {
    this.store.delete(ctx.user.user_id);
    await showMenu(ctx, "Оформление заявки отменено.");
  }

  async message(ctx) {
    const userId = ctx.user.user_id;
    const application = this.store.get(userId);
    if (!application) {
      await showMenu(ctx, "Выберите раздел в меню. Для обращения к менеджеру нажмите «Оставить заявку».");
      return;
    }
    if (application.step === "pending") {
      await this.prompt(ctx, application);
      return;
    }
    const text = ctx.message?.body?.text?.trim();
    if (!text || text.length > limits[application.step] || text.startsWith("/")) {
      await ctx.reply("Отправьте текст в пределах указанной длины. Для отмены используйте /cancel.");
      await this.prompt(ctx, application);
      return;
    }
    application[application.step] = text;
    application.step = { name: "contact", contact: "description", description: "pending" }[application.step];
    this.store.set(userId, application);
    if (application.step === "pending") await this.deliver(ctx);
    else await this.prompt(ctx, application);
  }

  async deliver(ctx) {
    const userId = ctx.user.user_id;
    const application = this.store.get(userId);
    if (!application || application.step !== "pending") {
      await ctx.reply("Нет заявки, ожидающей отправки.");
      return;
    }
    // Обычный текст: пользовательские данные не интерпретируются как HTML/Markdown.
    const notification = [
      "🔔 Новая заявка «АвтоДеталь36»",
      `Заявка: ${application.id}`,
      `Дата: ${application.createdAt}`,
      `Имя: ${application.name}`,
      `Контакт: ${application.contact}`,
      `Запчасть и автомобиль: ${application.description}`,
      `ID пользователя MAX: ${userId}`,
    ].join("\n\n");
    try {
      await this.notify(notification);
    } catch {
      console.error("Не удалось доставить уведомление менеджеру.");
      await ctx.reply("Не удалось отправить заявку. Она сохранена на 24 часа. Можно повторить отправку или связаться с нами через раздел «Контакты».", {
        attachments: [retryKeyboard],
      });
      return;
    }
    // Ошибка ответа клиенту не должна приводить к повторной доставке менеджеру.
    this.store.delete(userId);
    await showMenu(ctx, "✅ Спасибо! Ваша заявка отправлена. Мы свяжемся с вами в ближайшее время.");
  }
}
