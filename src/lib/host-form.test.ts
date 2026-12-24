import { describe, expect, it } from "vitest";

import {
  DEFAULT_FORM,
  ZERO_MOVES_HINT,
  clampField,
  formToConfig,
  hostBlocks,
  participantsLabel,
  startBlockReason,
} from "./host-form";

describe("экран ведущего: чистые функции", () => {
  it("RS-HOST-006: подпись счётчика согласована с числом участников", () => {
    const cases: [number, string][] = [
      [0, "участников"], [1, "участник"], [2, "участника"], [4, "участника"], [5, "участников"],
      [11, "участников"], [12, "участников"], [14, "участников"], [21, "участник"], [22, "участника"],
      [25, "участников"], [101, "участник"], [111, "участников"],
    ];
    for (const [count, label] of cases) expect(`${count} ${participantsLabel(count)}`).toBe(`${count} ${label}`);
  });

  it("RS-HOST-007: число набирается с клавиатуры — «25» остаётся 25, границы применяются при уходе из поля", () => {
    expect(clampField("2", 15, 40)).toBe(15); // промежуточная цифра в поле не трогается, зажим — только на blur
    expect(clampField("25", 15, 40)).toBe(25);
    expect(clampField("99", 15, 40)).toBe(40);
    expect(clampField("7", 0, 9)).toBe(7);
    expect(clampField("-3", 0, 9)).toBe(0);
    expect(clampField("3.6", 0, 9)).toBe(4);
  });

  it("RS-HOST-007: пустое или нечисловое значение заменяется минимумом; начальные значения 3, 1, 20", () => {
    expect(clampField("", 15, 40)).toBe(15);
    expect(clampField("  ", 0, 9)).toBe(0);
    expect(clampField("abc", 15, 40)).toBe(15);
    expect(formToConfig(DEFAULT_FORM)).toEqual({ researchMoves: 3, developmentMoves: 1, gameLength: 20 });
    expect(formToConfig({ researchMoves: "", developmentMoves: "12", gameLength: "25" })).toEqual({
      researchMoves: 0, developmentMoves: 9, gameLength: 25,
    });
  });

  it("RS-MOVE-014: при 0 исследований и 0 разработок старт заблокирован с подсказкой", () => {
    expect(startBlockReason({ researchMoves: 0, developmentMoves: 0, gameLength: 20 })).toBe(ZERO_MOVES_HINT);
    expect(startBlockReason({ researchMoves: 0, developmentMoves: 1, gameLength: 20 })).toBeNull();
    expect(startBlockReason({ researchMoves: 1, developmentMoves: 0, gameLength: 20 })).toBeNull();
  });

  it("RS-STATS-014: на итогах ведущего графики стоят над таблицей, во время игры таблицы нет", () => {
    expect(hostBlocks("finished")).toEqual(["charts", "results"]);
    expect(hostBlocks("playing")).toEqual(["charts", "lateQr"]);
    expect(hostBlocks("lobby")).toEqual(["lobby"]);
  });
});
