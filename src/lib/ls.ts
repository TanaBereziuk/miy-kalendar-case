// Безпечне сховище браузера (30.11, після огляду коду).
// У приватному режимі Safari та деяких вбудованих браузерах localStorage кидає помилку,
// і раніше весь застосунок падав білим екраном. Тепер такі стани просто живуть до перезавантаження.

export function lsGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function lsSet(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* сховище недоступне або переповнене — стан лише на цю сесію */
  }
}

export function lsRemove(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {
    /* немає сховища — нічого прибирати */
  }
}
