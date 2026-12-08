import { describe, expect, it } from 'vitest';
import { builtinFonts } from '../core/font';
import { defaultTextOptions, layoutText } from '../core/layout';
import { defaultProfile, fromMachine, generateGcode, outOfBounds, toMachine, toWork, type MachineProfile } from '../core/gcode';
import { NOTEBOOK, cleanNotes, layoutNotebook, nextStart, notebookLines, notebookOptions, pickStart, spreadProfile, spreadSize } from '../core/notebook';
import { bboxOf } from '../core/geometry';
import { lockProfile } from '../edition';

const font = builtinFonts()[0];
const opts = { ...defaultTextOptions, size: 4, lineHeight: 10, accuracy: 10 };
const { w: W, h: H } = spreadSize();
const turned = (turn: 'rail' | 'clips'): MachineProfile => ({ ...defaultProfile(), offsetX: 0, offsetY: 0, sheetTurn: turn, sheetW: W });
const long = Array.from({ length: 120 }, (_, i) => `Строка конспекта номер ${i + 1}.`).join('\n');

describe('конспект: разворот тетради', () => {
  it('перевод координат с поворотом обратим, начало листа — у нужного угла', () => {
    for (const turn of ['rail', 'clips'] as const) {
      const prof = turned(turn);
      for (const p of [[10, 20], [300, 5], [170, 200]] as [number, number][]) {
        const back = fromMachine(toMachine(p, prof, H), prof, H);
        expect(back[0]).toBeCloseTo(p[0], 6);
        expect(back[1]).toBeCloseTo(p[1], 6);
      }
    }
    expect(fromMachine([0, 0], turned('rail'), H)).toEqual([W, 0]);   // без сдвига — угол тетради
    // начало листа — где линия поля касается края тетради
    expect(fromMachine([0, 0], spreadProfile(defaultProfile(), 'rail'), H)).toEqual([W - NOTEBOOK.field, 0]);
    expect(fromMachine([0, 0], spreadProfile(defaultProfile(), 'clips'), H)).toEqual([NOTEBOOK.field, H]);
    // на столе разворот занимает H по X и W по Y
    const c = toWork([0, H], turned('rail'), H);
    expect(c[0]).toBeCloseTo(H); expect(c[1]).toBeCloseTo(W);
  });

  it('текст: сначала левая страница, потом правая, поле у внешних краёв', () => {
    const lay = layoutNotebook(long, font, opts, { page: 0, line: 0 });
    expect(lay.pages.length).toBeGreaterThan(1);
    const pg = lay.pages[0];
    const left = pg.paths.filter((p) => p.points[0][0] < NOTEBOOK.pageW);
    const right = pg.paths.filter((p) => p.points[0][0] >= NOTEBOOK.pageW);
    expect(left.length).toBeGreaterThan(0);
    expect(right.length).toBeGreaterThan(0);
    const bl = bboxOf(left)!, br = bboxOf(right)!;
    expect(bl.minX).toBeGreaterThanOrEqual(NOTEBOOK.field);          // не на поле левой страницы
    expect(br.maxX).toBeLessThanOrEqual(W - NOTEBOOK.field + 0.5);   // не на поле правой
    expect(bl.maxX).toBeLessThanOrEqual(NOTEBOOK.pageW - NOTEBOOK.inner + 0.5); // отступ от корешка слева
    expect(br.minX).toBeGreaterThanOrEqual(NOTEBOOK.pageW + NOTEBOOK.inner - 0.5); // и справа
    expect(bboxOf(pg.paths)!.maxY).toBeLessThanOrEqual(H);
  });

  it('старт с правой страницы и с 5-й строки', () => {
    const o = notebookOptions(opts);
    const lay = layoutNotebook('Тема: Фотосинтез', font, opts, { page: 1, line: 4 });
    const b = bboxOf(lay.pages[0].paths)!;
    expect(b.minX).toBeGreaterThanOrEqual(NOTEBOOK.pageW);
    expect(b.minY).toBeGreaterThan(o.margins.top + 4 * o.lineHeight - 1);
    expect(lay.end).toEqual({ page: 1, line: 5 });
    expect(nextStart(lay.end)).toEqual({ page: 1, line: 5 });
    expect(nextStart({ page: 3, line: 2 })).toEqual({ page: 1, line: 2 });
  });

  it('тап по превью выбирает страницу и строку', () => {
    const o = notebookOptions(opts);
    const base3 = o.margins.top + o.size + 3 * o.lineHeight;
    expect(pickStart([50, base3 - 2], opts)).toEqual({ page: 0, line: 3 });
    expect(pickStart([250, 1], opts)).toEqual({ page: 1, line: 0 });
    expect(pickStart([250, 999], opts).line).toBe(notebookLines(opts) - 1);
  });

  it('G-код разворота: пауза «переверните лист», поле стола проверяется с поворотом', () => {
    const prof = lockProfile(turned('rail'));
    expect(prof.sheetTurn).toBeUndefined(); // поворот не сохраняется в профиль
    const p = turned('rail');
    const lay = layoutNotebook(long, font, opts, { page: 0, line: 0 });
    const sections = lay.pages.map((pg, i) => ({ paths: pg.paths, pauseMessage: i ? 'Переверните лист тетради' : undefined }));
    const lines = generateGcode({ sections, sheetH: H }, p);
    expect(lines.filter((l) => l === 'M0').length).toBe(lay.pages.length - 1);
    // от угла тетради разворот (340 мм) не влезает в ход 300 мм: дальний край левой страницы недоступен
    const bad = outOfBounds(lay.pages[0].paths, p, H);
    expect(bad.length).toBeGreaterThan(0);
    expect(bad.every((i) => lay.pages[0].paths[i].points.some(([x]) => x < W - 300))).toBe(true);
    // от линии поля — весь текст разворота в ходе машины, в обе стороны
    for (const turn of ['rail', 'clips'] as const) expect(outOfBounds(lay.pages[0].paths, spreadProfile(defaultProfile(), turn), H)).toEqual([]);
  });

  it('конспект без Markdown и пустых строк — как пишет студент', () => {
    const md = '### ПРЕПАРИРОВАНИЕ ЗУБОВ\n\n### 1\\. Общая характеристика\n\nКоронка — это **несъёмная** конструкция.\n\n*Изготавливается из гильзы.\n* Имеет толщину.\nЦена \\$5, формула $x^2$\n\n\n';
    expect(cleanNotes(md)).toBe('ПРЕПАРИРОВАНИЕ ЗУБОВ\n1. Общая характеристика\nКоронка — это несъёмная конструкция.\n– Изготавливается из гильзы.\n– Имеет толщину.\nЦена \\$5, формула $x^2$');
    const withGaps = layoutNotebook(md.repeat(20), font, opts, { page: 0, line: 0 });
    const plain = layoutText(md.repeat(20), font, notebookOptions(opts), { w: NOTEBOOK.pageW, h: NOTEBOOK.pageH });
    expect(withGaps.lines).toBeLessThan(plain.lines); // пустые строки больше не тратят место
  });

  it('в тетради каждый подъём выше и нажим глубже; продолжение и проверка без чернил это понимают', () => {
    const base = defaultProfile(); // GUANGKU: пишет Z3, поднята Z-1.5, подъём выше 4, нажим 1.5
    const p = spreadProfile(base, 'rail');
    expect(p.penUp).toMatch(/Z-5.5 /);
    expect(p.penDown).toMatch(/Z4.5 /);
    const lay = layoutNotebook(long, font, opts, { page: 0, line: 0 });
    const lines = generateGcode({ sections: [{ paths: lay.pages[0].paths }], sheetH: H }, p);
    expect(lines.some((l) => /Z-1.5 /.test(l))).toBe(false);   // обычной низкой высоты больше нет
    expect(lines.filter((l) => l === p.penDown.trim()).length).toBeGreaterThan(100);
  });
});
