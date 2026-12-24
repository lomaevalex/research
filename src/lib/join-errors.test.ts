import { describe, expect, it } from "vitest";

import { NAME_TAKEN_TEXT, STARTED_TEXT, joinErrorText } from "./join-errors";

describe("тексты отказа входа", () => {
  it("RS-JOIN-006: name_taken показывается как «Это имя уже занято — добавьте первую букву фамилии»", () => {
    expect(NAME_TAKEN_TEXT).toBe("Это имя уже занято — добавьте первую букву фамилии");
    expect(joinErrorText(409, "name_taken")).toBe(NAME_TAKEN_TEXT);
  });

  it("RS-JOIN-008: started показывается русским текстом, а не кодом", () => {
    expect(joinErrorText(409, "started")).toBe(STARTED_TEXT);
    expect(STARTED_TEXT).not.toContain("started");
  });

  it("RS-JOIN-015: 404 показывается как «Комната не найдена», остальные ошибки — текстом сервера", () => {
    expect(joinErrorText(404, "что угодно")).toBe("Комната не найдена");
    expect(joinErrorText(409, "Игра уже завершена")).toBe("Игра уже завершена");
  });
});
