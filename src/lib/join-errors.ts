/** Тексты отказа входа для игрока (RS-JOIN-006, RS-JOIN-008, RS-JOIN-015, RS-JOIN-018). */

export const NAME_TAKEN_TEXT = "Это имя уже занято — добавьте первую букву фамилии";

export const STARTED_TEXT =
  "Игра уже началась, и это имя в ней занято. Вернуться можно только с устройства, с которого вы входили. Если вы новый участник — введите другое имя.";

export const FINISHED_TEXT =
  "Игра уже завершилась — войти в неё нельзя. Свои итоги можно открыть только с устройства, с которого вы играли.";

export const ROOM_NOT_FOUND_TEXT = "Комната не найдена";

/** Сервер отдаёт `name_taken`, `started` и `finished` кодами — текст подставляет экран. */
export function joinErrorText(status: number, error: string): string {
  if (status === 404) return ROOM_NOT_FOUND_TEXT;
  if (error === "name_taken") return NAME_TAKEN_TEXT;
  if (error === "started") return STARTED_TEXT;
  if (error === "finished") return FINISHED_TEXT;
  return error;
}
