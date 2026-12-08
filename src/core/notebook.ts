// Конспект в тетради: текст на разворот (левая + правая страница), начало с любой строки.
import type { Font } from './font';
import { penZ, shiftPenZ, type MachineProfile, type SheetTurn } from './gcode';
import type { Pt } from './geometry';
import { layoutText, linesPerPage, type LaidOutPage, type LayoutResult, type TextOptions } from './layout';

/**
 * Школьная тетрадь: страница 170×205 мм, клетка 5 мм. Отступы с двух сторон страницы:
 * field — красное поле у внешнего края, inner — от корешка (2 клетки).
 */
export interface NotebookSize { pageW: number; pageH: number; field: number; inner: number }
export const NOTEBOOK: NotebookSize = { pageW: 170, pageH: 205, field: 25, inner: 10 };
const CELL = 5;
const GAP = 3; // текст не вплотную к красной линии поля, мм

/** Где начать: страница разворота (0 — левая, 1 — правая) и строка (с 0). */
export interface NotebookStart { page: number; line: number }
export interface NotebookSettings extends NotebookStart { turn: SheetTurn }
export const defaultNotebook = (): NotebookSettings => ({ turn: 'rail', page: 0, line: 0 });

export const spreadSize = (nb: NotebookSize = NOTEBOOK) => ({ w: nb.pageW * 2, h: nb.pageH });

/**
 * Профиль на время письма разворота: лист повёрнут, начало листа — там, где красная линия поля
 * касается края тетради ('rail': верхний край правой страницы, 'clips': нижний край левой).
 * Так текст разворота (≈284 мм) помещается в ход машины 300 мм; от угла тетради — не помещается.
 */
export function spreadProfile(prof: MachineProfile, turn: SheetTurn, nb: NotebookSize = NOTEBOOK): MachineProfile {
  const p: MachineProfile = { ...prof, sheetTurn: turn, sheetW: nb.pageW * 2, offsetX: 0, offsetY: nb.field };
  // Страницы разной толщины (у одной стороны много листов): ручка каждый раз поднимается
  // на liftHigh выше и опускается на press глубже — пишет и на тонкой, и не цепляет толстую.
  const zu = penZ(prof.penUp), zd = penZ(prof.penDown);
  if (zu === null || zd === null || zu === zd) return p;
  const dir = Math.sign(zu - zd);
  return { ...p, penUp: shiftPenZ(p.penUp, dir * (prof.liftHigh ?? 0)), penDown: shiftPenZ(p.penDown, -dir * (prof.press ?? 0)), liftHigh: 0, press: 0 };
}

export const originHint = (turn: SheetTurn) =>
  turn === 'rail' ? 'точка, где красная линия поля правой страницы касается верхнего края' : 'точка, где красная линия поля левой страницы касается нижнего края';

/** Линии полей и корешок разворота — для показа на экране. */
export function spreadGuides(nb: NotebookSize = NOTEBOOK) {
  const { w, h } = spreadSize(nb);
  return [nb.field, nb.pageW - nb.inner, nb.pageW, nb.pageW + nb.inner, w - nb.field].map((x) => ({ points: [[x, 0], [x, h]] as Pt[] }));
}

/**
 * Поля страницы для раскладки. Раскладываем как левую страницу (поле слева),
 * правую потом сдвигаем: ширина строк у обеих одинаковая.
 * Базовая линия первой строки лежит на второй линии клетки, дальше строки идут через клетку.
 */
export function notebookOptions(opts: TextOptions, nb: NotebookSize = NOTEBOOK): TextOptions {
  // первая строка — на 2-й линии клетки; снизу свободно 4 клетки и больше (на толстой стороне тетради низ не дописывается)
  const top = Math.max(1, 2 * CELL - opts.size);
  return { ...opts, pageNumbers: false, margins: { top, bottom: 4 * CELL, left: nb.field + GAP, right: nb.inner } };
}

export function notebookLines(opts: TextOptions, nb: NotebookSize = NOTEBOOK): number {
  return linesPerPage(notebookOptions(opts, nb), { w: nb.pageW, h: nb.pageH });
}

/** Строка под точкой разворота (тап по превью). */
export function pickStart(pt: Pt, opts: TextOptions, nb: NotebookSize = NOTEBOOK): NotebookStart {
  const o = notebookOptions(opts, nb);
  const n = notebookLines(opts, nb);
  const line = Math.ceil((pt[1] - o.margins.top - o.size) / o.lineHeight);
  return { page: pt[0] < nb.pageW ? 0 : 1, line: Math.max(0, Math.min(n - 1, line)) };
}

/** Следующий текст — с места, где кончился этот (на том развороте, куда он дошёл). */
export function nextStart(end: { page: number; line: number }): NotebookStart {
  return { page: end.page % 2, line: end.line };
}

/**
 * Текст конспекта — как пишет студент: без разметки Markdown (### заголовки, *звёздочки*, \. экраны)
 * и без пустых строк между абзацами (абзац и так начинается с новой строки и красной строки).
 */
export function cleanNotes(text: string): string {
  return text.replace(/\r/g, '').split('\n')
    .map((l) => l
      .replace(/^\s*#{1,6}\s*/, '')                       // ### Заголовок
      .replace(/^\s*[*•]\s*(?=\S)/, '– ')                  // * пункт списка
      .replace(/(\*\*|__)(.+?)\1/g, '$2')                 // **жирный**
      .replace(/\\([.()\-#*_!+[\]])/g, '$1')             // 1\. → 1. (но \$ — знак доллара — оставляем)
      .trimEnd())
    .filter((l) => l.trim())
    .join('\n');
}

export interface NotebookLayout extends LayoutResult {
  /** Разворот за разворотом, координаты разворота (как читаем). */
  pages: LaidOutPage[];
  perPage: number;
}

export function layoutNotebook(text: string, font: Font, opts: TextOptions, start: NotebookStart, fallback?: Font, nb: NotebookSize = NOTEBOOK): NotebookLayout {
  const o = notebookOptions(opts, nb);
  const perPage = notebookLines(opts, nb);
  const page = start.page ? 1 : 0;
  const line = Math.max(0, Math.min(perPage - 1, Math.round(start.line) || 0));
  // пропуск до места старта — пустыми строками (у пустых строк нет штрихов)
  const pad = page * perPage + line;
  // хвостовые пустые строки не сдвигают «где кончился текст»
  const lay = layoutText('\n'.repeat(pad) + cleanNotes(text), font, o, { w: nb.pageW, h: nb.pageH }, fallback);
  // правая страница зеркальна: от корешка отступ inner, красное поле у внешнего (правого) края
  const dx = nb.pageW + nb.inner - (nb.field + GAP);
  const pages: LaidOutPage[] = [];
  for (let i = 0; i < lay.pages.length; i += 2) {
    const l = lay.pages[i], r = lay.pages[i + 1];
    pages.push({
      paths: [...l.paths, ...(r?.paths.map((p) => ({ ...p, points: p.points.map(([x, y]) => [x + dx, y] as Pt) })) ?? [])],
      groups: [...l.groups, ...(r?.groups ?? [])],
    });
  }
  return { ...lay, pages, lines: lay.lines - pad, perPage };
}
