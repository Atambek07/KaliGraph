import { describe, expect, it } from 'vitest';
import { SimTransport } from '../grbl/transport';
import { GrblController, buildResume } from '../grbl/controller';
import { explainResponse, parseStatus } from '../grbl/codes';
import { defaultProfile, generateGcode } from '../core/gcode';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('разбор ответов GRBL', () => {
  it('статус', () => {
    const s = parseStatus('<Idle|MPos:1.000,2.000,0.000|FS:0,0|WCO:1.000,0.000,0.000>');
    expect(s?.state).toBe('Idle');
    expect(s?.wpos).toEqual([0, 2, 0]);
  });
  it('ошибки по-русски', () => {
    expect(explainResponse('error:9')).toMatch(/Разблокировать/);
    expect(explainResponse('ALARM:1')).toMatch(/концевик/i);
    expect(explainResponse('ok')).toBeNull();
  });
});

describe('симулятор + контроллер', () => {
  it('отвечает на $$ и $I', async () => {
    const sim = new SimTransport({ speed: 1000 });
    const c = new GrblController();
    await c.attach(sim);
    const r = await c.command('$I');
    expect(r.join('\n')).toMatch(/VER:1\.1/);
    await c.command('$$');
    expect(c.settings[110]).toBeDefined();
    await c.detach();
  });

  it('потоково пишет задание целиком и рисует ручкой', async () => {
    const sim = new SimTransport({ speed: 2000 });
    const prof = defaultProfile();
    const paths = Array.from({ length: 40 }, (_, i) => ({ points: [[10 + i, 10], [10 + i, 30], [12 + i, 30]] as [number, number][] }));
    const lines = generateGcode({ sections: [{ paths }], sheetH: 297 }, prof);
    let drawn = 0;
    sim.onMove((m) => { if (m.penDown) drawn += Math.hypot(m.to[0] - m.from[0], m.to[1] - m.from[1]); });
    const c = new GrblController();
    await c.attach(sim);
    c.stream(lines);
    for (let i = 0; i < 400 && c.progress?.running; i++) await wait(10);
    expect(c.progress?.running).toBe(false);
    expect(c.progress?.error).toBeUndefined();
    expect(c.progress?.acked).toBe(lines.length);
    await wait(100);
    expect(drawn).toBeGreaterThan(40 * 22 * 0.95);
    await c.detach();
  });

  it('пауза M0 ждёт «продолжить»', async () => {
    const sim = new SimTransport({ speed: 2000 });
    const prof = defaultProfile();
    const sec = { paths: [{ points: [[1, 1], [5, 5]] as [number, number][] }] };
    const lines = generateGcode({ sections: [sec, { ...sec, pauseMessage: 'Положите новый лист' }], sheetH: 297 }, prof);
    const c = new GrblController();
    await c.attach(sim);
    c.stream(lines);
    for (let i = 0; i < 100 && !c.progress?.paused; i++) await wait(10);
    expect(c.progress?.paused).toBe(true);
    expect(c.progress?.message).toBe('Положите новый лист');
    c.resume();
    for (let i = 0; i < 300 && c.progress?.running; i++) await wait(10);
    expect(c.progress?.running).toBe(false);
    expect(c.progress?.error).toBeUndefined();
    await c.detach();
  });

  it('обрыв связи запоминает строку, продолжение собирается правильно', async () => {
    const sim = new SimTransport({ speed: 1 });
    const prof = defaultProfile();
    const paths = Array.from({ length: 200 }, (_, i) => ({ points: [[i % 150, 10], [i % 150, 60]] as [number, number][] }));
    const lines = generateGcode({ sections: [{ paths }], sheetH: 297 }, prof);
    const c = new GrblController();
    await c.attach(sim);
    c.stream(lines);
    await wait(150);
    sim.unplug();
    expect(c.connected).toBe(false);
    expect(c.progress?.error).toMatch(/Связь потеряна/);
    const idx = c.lastAckedIndex;
    expect(idx).toBeGreaterThan(0);
    expect(idx).toBeLessThan(lines.length - 1);
    const res = buildResume(lines, idx, prof.penUp, prof.penDown);
    expect(res.lines.slice(0, 3)).toEqual(['G21', 'G90', prof.penUp]);
    expect(res.lines[3]).toMatch(/^G0 X/);
    expect(res.lines[res.lines.length - 1]).toBe(lines[lines.length - 1]);
    expect(res.lines.length).toBeLessThanOrEqual(lines.length - idx - 1 + 6);
  });

  it('СТОП — мягкий сброс, задание прекращается', async () => {
    const sim = new SimTransport({ speed: 1 });
    const prof = defaultProfile();
    const lines = generateGcode({ sections: [{ paths: [{ points: [[0, 0], [150, 0], [150, 150]] }] }] , sheetH: 297 }, prof);
    const c = new GrblController();
    await c.attach(sim);
    c.stream(lines);
    await wait(50);
    await c.stop(prof.penUp);
    expect(c.progress?.running).toBe(false);
    expect(c.progress?.error).toMatch(/Остановлено/);
    await c.detach();
  });
});

/** Плата без движения: отвечает ok на каждую строку по команде теста. */
function fakeBoard() {
  let rx: (l: string) => void = () => {};
  const sent: string[] = [];
  const t = {
    kind: 'serial' as const,
    write: async (s: string) => { for (const l of s.split('\n')) if (l.trim() && l !== '?') sent.push(l.trim()); },
    writeByte: async () => {},
    onLine: (cb: (l: string) => void) => { rx = cb; },
    onClose: () => {},
    close: async () => {},
  };
  return { t, sent, say: (l: string) => rx(l) };
}

describe('продолжение после обрыва', () => {
  it('buildResume понимает G01/G00 и строки «X… Y…» без G', () => {
    const lines = ['G21', 'G90', 'G00 X5 Y5', 'G10 L20 P1 X0 Y0', 'M3', 'G01 X10 Y-20 F2000', 'X12.5', 'Y-22', 'M5'];
    const r = buildResume(lines, 7, 'M5', 'M3');
    expect(r.lines).toContain('G0 X12.5 Y-22');
    expect(r.lines.slice(0, 5)).toContain('M3'); // ручка была внизу
    expect(r.lines.slice(-1)).toEqual(['M5']);
  });

  it('комментарий не «подтверждается» раньше строк перед ним', async () => {
    const b = fakeBoard();
    const c = new GrblController();
    const att = c.attach(b.t as never);
    b.say('Grbl 1.1h');
    await att;
    c.stream(['G1 X1', 'G1 X2', '; Положите новый лист', 'M0']);
    expect(c.lastAckedIndex).toBe(-1);
    b.say('ok');
    expect(c.lastAckedIndex).toBe(0);
    b.say('ok'); b.say('ok');
    expect(c.lastAckedIndex).toBe(3);
    await c.detach();
  });

  it('после сброса платы начало листа надо задать заново', async () => {
    const b = fakeBoard();
    const c = new GrblController();
    const att = c.attach(b.t as never);
    b.say('Grbl 1.1h');
    await att;
    const started = Date.now();
    await wait(5);
    expect(c.originLostSince(started)).toBe(false);
    b.say('Grbl 1.1h'); // переподключение перезагрузило плату
    expect(c.originLostSince(started)).toBe(true);
    const cmd = c.command('G10 L20 P1 X0 Y0');
    b.say('error:9'); // тревога — начало не задано
    await expect(cmd).rejects.toThrow();
    expect(c.originLostSince(started)).toBe(true);
    const ok = c.command('G10 L20 P1 X0 Y0');
    b.say('ok');
    await ok;
    expect(c.originLostSince(started)).toBe(false);
    // СТОП (мягкий сброс 0x18) координаты не обнуляет — продолжать можно
    const t2 = Date.now();
    await wait(5);
    await c.realtime(0x18);
    b.say('Grbl 1.1h');
    expect(c.originLostSince(t2)).toBe(false);
    await c.detach();
  });
});
