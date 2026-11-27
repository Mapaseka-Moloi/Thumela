/**
 * Who is allowed to order transfers from the bot.
 *
 * Set ADMIN_IDS in .env to one or more Telegram user IDs, comma separated:
 *   ADMIN_IDS=123456789,987654321
 *
 * Ask @userinfobot in Telegram to find your own ID.
 */
export function parseAdminIds(raw: string | undefined): number[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((part) => Number(part.trim()))
    .filter((id) => Number.isInteger(id) && id > 0);
}

/**
 * True when the user may use the bot. An empty admin list means nobody is
 * authorised, so transfers stay disabled until ADMIN_IDS is configured.
 */
export function isAuthorized(adminIds: number[], userId: number | undefined): boolean {
  if (adminIds.length === 0) return false;
  return userId !== undefined && adminIds.includes(userId);
}
