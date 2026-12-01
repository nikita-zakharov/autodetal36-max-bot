import "dotenv/config";
import { Bot } from "@maxhub/max-bot-api";
import { readConfig } from "./src/config.js";
import { ApplicationStore } from "./src/storage.js";
import { registerHandlers } from "./src/handlers.js";

async function main() {
  const { token, ownerId, databasePath } = readConfig();
  const store = new ApplicationStore(databasePath);
  const bot = new Bot(token);
  const drain = registerHandlers(bot, store, ownerId);
  const cleanup = setInterval(() => store.cleanup(), 60_000);
  cleanup.unref();

  const stop = () => bot.stopPolling();
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  try {
    await bot.api.setMyCommands([
      { name: "start", description: "Главное меню АвтоДеталь36" },
      { name: "cancel", description: "Отменить заявку" },
      { name: "id", description: "Узнать свой ID MAX" },
    ]);
    console.log("MAX-бот «АвтоДеталь36» запускается.");
    await bot.start();
  } finally {
    clearInterval(cleanup);
    process.removeListener("SIGINT", stop);
    process.removeListener("SIGTERM", stop);
    await drain();
    store.close();
  }
}

main().catch(() => {
  console.error("Бот остановлен с ошибкой. Проверьте настройки, доступ к базе и API MAX.");
  process.exitCode = 1;
});
