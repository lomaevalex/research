/**
 * Проверки по исходным файлам: тексты, токены темы и отсутствие удалённого кода.
 * Файлы читаются как текст через `?raw`; стили — с диска (CSS в тестах заглушён).
 */
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import packageJson from "../../package.json?raw";
import favicon from "../../public/favicon.svg?raw";
import gameBoard from "../components/GameBoard.tsx?raw";
import howToPlay from "../components/HowToPlay.tsx?raw";
import rootRoute from "../routes/__root.tsx?raw";
import hostRoute from "../routes/host.tsx?raw";
import indexRoute from "../routes/index.tsx?raw";
import playRoute from "../routes/play.tsx?raw";
import soloRoute from "../routes/solo.tsx?raw";
import * as game from "./game";
import * as gameStore from "./game-store";
import * as rooms from "./rooms.server";

const styles = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
const count = (text: string, part: string) => text.split(part).length - 1;
const darkBlock = styles.slice(styles.indexOf(".dark {"), styles.indexOf("@layer base"));
const lightBlock = styles.slice(styles.indexOf(":root {"), styles.indexOf(".dark {"));
const token = (block: string, name: string) =>
  new RegExp(`--${name}:\\s*([^;]+);`).exec(block)?.[1]?.trim() ?? null;

describe("неиспользуемый код удалён (B-5)", () => {
  it("RS-STATS-021: на сервере нет awardTopColor, topThree, COLOR_COUNT", () => {
    for (const name of ["awardTopColor", "topThree", "COLOR_COUNT"]) expect(Object.keys(rooms)).not.toContain(name);
  });

  it("RS-HOST-021: серверное удаление комнаты остаётся частью контракта", () => {
    const room = rooms.createRoom();
    rooms.deleteRoom(room.code);
    expect(rooms.rooms.has(room.code)).toBe(false);
  });

  it("RS-LOAD-013: в правилах партии нет серверного хранилища и неиспользуемых функций", () => {
    for (const name of ["getOrCreateSession", "resetSession", "revealBoard"]) {
      expect(Object.keys(gameStore)).not.toContain(name);
    }
    expect(Object.keys(game)).not.toContain("CENTER");
    expect(Object.keys(game)).toContain("validateConfig");
    const files = Object.keys(import.meta.glob(["./*.ts", "../components/*.tsx", "../hooks/*"]));
    expect(files).not.toContain("./multiplayer-store.ts");
    expect(files).not.toContain("../components/QrCode.tsx");
    expect(files.filter((file) => file.startsWith("../hooks/"))).toEqual([]);
    expect(packageJson).not.toContain('"qrcode"');
    expect(packageJson).toContain('"qrcode.react"');
  });
});

describe("тексты и метаданные (B-6, B-7)", () => {
  it("RS-UI-001: карточка «Игра с ведущим» описывает четыре графика и итоги", () => {
    expect(indexRoute).toContain("Панель ведущего: QR для входа, четыре графика во время игры и итоги партии.");
    expect(indexRoute).not.toContain("общая таблица и график очков");
  });

  it("RS-UI-022: описание страницы ведущего говорит о графиках партии и итоговой таблице", () => {
    const text =
      "Создайте комнату Hypothesis Research, покажите QR-код игрокам и следите за графиками партии; после завершения — итоговая таблица.";
    expect(count(hostRoute, text)).toBe(2);
    expect(hostRoute).not.toContain("таблицей лидеров");
  });

  it("RS-UI-023: имя пакета — hypothesis-research, twitter:site нет, значок сайта свой", () => {
    expect((JSON.parse(packageJson) as { name: string }).name).toBe("hypothesis-research");
    expect(rootRoute).not.toContain("twitter:site");
    expect(rootRoute).not.toContain("@Lovable");
    expect(rootRoute).toContain('href: "/favicon.svg"');
    expect(rootRoute).not.toContain("favicon.ico");
    expect(favicon).toContain("<svg");
    expect(Object.keys(import.meta.glob("../../public/*"))).not.toContain("../../public/favicon.ico");
  });

  it("RS-UI-002: номер версии 2.9 стоит на всех экранах", () => {
    expect(count(indexRoute, "Hypothesis Research v2.9")).toBe(3);
    for (const source of [indexRoute, hostRoute, playRoute, soloRoute]) {
      expect(source).toContain("Research 2.9");
      expect(source).not.toMatch(/Research v?2\.3/);
    }
  });
});

describe("экраны игрока и тренировки (C-8, A-5)", () => {
  it("RS-JOIN-003, RS-JOIN-016: ссылка «← На главную» на экранах входа и потери связи одна — в верхней строке карточки", () => {
    // одна в Shell (вход, ожидание, «Связь потеряна») и одна в блоке итогов игрока
    expect(count(playRoute, "← На главную")).toBe(2);
    const shell = playRoute.slice(playRoute.indexOf("function Shell"));
    expect(count(shell, "← На главную")).toBe(1);
  });

  it("RS-SOLO-005: тренировка хранит партию в localStorage, «Начать заново» её стирает", () => {
    expect(soloRoute).toContain("persistKey={SOLO_STATE_KEY}");
    expect(soloRoute).toContain("localStorage.removeItem(SOLO_STATE_KEY)");
  });
});

describe("палитра (C-9, C-10)", () => {
  it("RS-UI-008: токены тёмной темы совпадают с эталоном и не имеют цветности", () => {
    expect(token(darkBlock, "background")).toBe("oklch(0.16 0 0)");
    expect(token(darkBlock, "card")).toBe("oklch(0.21 0 0)");
    expect(token(darkBlock, "foreground")).toBe("oklch(0.96 0 0)");
    expect(token(darkBlock, "muted-foreground")).toBe("oklch(0.72 0 0)");
    expect(token(darkBlock, "border")).toBe("oklch(1 0 0 / 10%)");
    for (const name of ["destructive-foreground", "secondary", "muted", "accent", "popover", "primary"]) {
      expect(token(darkBlock, name)).toMatch(/^oklch\([\d.]+ 0 0\)$/);
    }
  });

  it("RS-UI-011, RS-UI-012: цвета поля, рамки фазы, выделения и кнопок заданы токенами для обеих тем", () => {
    const names = [
      "board-frame", "tile-closed", "tile-center", "tile-positive", "tile-positive-ink", "tile-negative",
      "tile-ink-strong", "tile-removed", "tile-removed-ink", "dev-outline", "tile-interval-l",
      "tile-interval-shift", "phase-research", "phase-research-soft", "phase-development",
      "phase-development-soft", "select-outline", "remove-outline", "action", "action-hover", "action-idle",
      "action-ink", "remove-action", "remove-action-hover", "remove-action-ink",
    ];
    for (const name of names) {
      expect(token(lightBlock, name), `:root --${name}`).not.toBeNull();
      expect(token(darkBlock, name), `.dark --${name}`).not.toBeNull();
      expect(token(darkBlock, name), `--${name} различается по темам`).not.toBe(token(lightBlock, name));
    }
    // рамка удаляемой фичи: тёмная в светлой теме, светлая в тёмной
    expect(token(lightBlock, "remove-outline")).toBe("oklch(0 0 0)");
    expect(token(darkBlock, "remove-outline")).toBe("oklch(1 0 0)");
  });

  it("RS-UI-011, RS-UI-012: в компоненте поля нет прямых классов amber, sky, neutral-900, outline-black", () => {
    expect(gameBoard).not.toMatch(/\b(amber|sky|neutral)-\d|outline-black|text-white/);
    for (const name of ["phase-research", "phase-development", "select-outline", "remove-outline", "action"]) {
      expect(gameBoard).toContain(`var(--${name})`);
    }
  });
});

describe("дефекты приёмочного прогона 2.8 (D-01, D-02, D-03)", () => {
  it("RS-UI-009: заголовки набраны Manrope, Space Grotesk не подключается", () => {
    expect(styles).toContain('--font-display: "Manrope"');
    expect(styles).not.toContain("Space Grotesk");
    expect(rootRoute).not.toMatch(/Space\+?\s?Grotesk/);
    expect(rootRoute).toContain("family=Manrope");
    expect(rootRoute).toContain("family=JetBrains+Mono");
  });

  it("RS-UI-016: окно «Как играть» рисуется в document.body, список прокручивается внутри окна", () => {
    expect(howToPlay).toContain("createPortal(");
    expect(howToPlay).toContain("document.body");
    expect(howToPlay).toContain("max-h-[calc(100dvh-2rem)]");
    expect(howToPlay).toContain("overflow-y-auto");
    expect(howToPlay).not.toContain("absolute right-3 top-3");
  });

  it("RS-SCORE-009: интервал в клетке допускает перенос только после двоеточия", () => {
    expect(gameBoard).toContain('label.indexOf(":") + 1');
    expect(count(gameBoard, "<wbr />")).toBe(1);
    expect(gameBoard).not.toContain("whitespace-nowrap");
  });
});
