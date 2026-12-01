export function readConfig(env = process.env) {
  const token = env.BOT_TOKEN?.trim();
  const ownerId = Number(env.OWNER_ID);
  if (!token) throw new Error("Укажите BOT_TOKEN в .env");
  if (!Number.isSafeInteger(ownerId) || ownerId <= 0) {
    throw new Error("OWNER_ID должен быть положительным безопасным целым числом");
  }
  return { token, ownerId, databasePath: env.DATABASE_PATH || "data/bot.sqlite" };
}
