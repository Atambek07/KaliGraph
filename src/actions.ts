// Общие действия: начать письмо, пауза, СТОП, продолжить после обрыва.
import { create } from 'zustand';
import { ctl } from './machine';
import type { StreamProgress } from './grbl/controller';
import { resumePlan } from './mobile/jobs';
import { boundsGcode, jobBounds } from './core/gcode';
import { preparePrint, sheetProfile, type Prepared } from './printing';
import { findFont, useApp } from './store';

export const useAnim = create<{ playing: boolean; t: number; speed: number; on: boolean; travel: boolean; bed: boolean; bedX: number; bedY: number }>(() => ({
  playing: false, t: 0, speed: 10, on: false, travel: false,
  // фото стола GUANGKU под листом; bedX/bedY — где на столе (в см по его шкале) лежит левый нижний угол листа
  bed: true, bedX: 0, bedY: 0,
}));

/**
 * Последнее отправленное задание — для «Продолжить с места остановки».
 * progress — его собственный прогресс: обвод границ и тест мастера заменяют ctl.progress, но продолжение не теряется.
 */
export const lastJob: { lines: string[] | null; progress: StreamProgress | null } = { lines: null, progress: null };

export function currentPrepared(): Prepared {
  const s = useApp.getState();
  const prof = s.profiles.find((p) => p.id === s.activeProfileId) ?? s.profiles[0];
  return preparePrint(s.doc, findFont(s.doc.fontId, s.userFonts), prof, s.optimize, s.printPage);
}

export function startWriting(prepared?: Prepared) {
  const s = useApp.getState();
  if (!ctl.connected) {
    s.notify('Сначала подключите машину (кнопка вверху) или включите симулятор.', 'error');
    return;
  }
  if (ctl.progress?.running) {
    s.notify('Машина уже пишет. Дождитесь окончания или нажмите СТОП.', 'info');
    return;
  }
  if (ctl.status.state === 'Alarm') {
    s.notify('Машина в состоянии тревоги. Нажмите «Разблокировать» в разделе «Пульт».', 'error');
    return;
  }
  const p = prepared ?? currentPrepared();
  if (p.badCount > 0) {
    s.notify(`Печать запрещена: ${p.badCount} линий выходят за рабочее поле машины (подсвечены красным). Уменьшите текст/рисунок или поля.`, 'error');
    s.setModule('print');
    return;
  }
  if (!p.sections.some((x) => x.paths.length)) {
    s.notify('Нечего писать: лист пустой.', 'info');
    return;
  }
  const prof = s.profiles.find((x) => x.id === s.activeProfileId) ?? s.profiles[0];
  ctl.mode = prof.streaming;
  lastJob.lines = p.lines;
  try { if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission(); } catch { /* нет */ }
  ctl.stream(p.lines);
  lastJob.progress = ctl.progress;
  s.notify('Пишем! Пауза — пробел, СТОП — Esc.', 'success');
}

export function togglePause() {
  if (!ctl.progress?.running) return;
  if (ctl.progress.paused || ctl.status.state.startsWith('Hold')) ctl.resume();
  else ctl.pause();
}

export function emergencyStop() {
  const s = useApp.getState();
  const prof = s.profiles.find((x) => x.id === s.activeProfileId) ?? s.profiles[0];
  if (!ctl.connected) return;
  ctl.stop(prof.penUp);
  s.notify('СТОП. Машина остановлена, ручка поднимается.', 'error');
}

/** Отправить на машину готовый G-код из файла (например, сделанный другой программой). */
export async function sendGcodeFile(file: File) {
  const s = useApp.getState();
  if (!ctl.connected) return s.notify('Сначала подключите машину или симулятор.', 'error');
  if (ctl.progress?.running) return s.notify('Машина уже пишет. Дождитесь окончания или нажмите СТОП.', 'info');
  if (file.size > 30_000_000) return s.notify('Файл слишком большой (больше 30 МБ).', 'error');
  // комментарии «; …» и «( … )» убираем — плата их не ждёт
  const lines = (await file.text()).split(/\r?\n/).map((l) => l.replace(/\(.*?\)/g, '').replace(/;.*$/, '').trim()).filter((l) => l && !l.startsWith('%'));
  if (!lines.length) return s.notify('В файле нет команд G-кода.', 'error');
  const moves = lines.filter((l) => /^G0?[01]/i.test(l)).length;
  if (!confirm(`Отправить «${file.name}» на машину? ${lines.length} строк, из них ${moves} движений. Перед стартом поставьте ручку в начальную точку.`)) return;
  const prof = s.profiles.find((x) => x.id === s.activeProfileId) ?? s.profiles[0];
  ctl.mode = prof.streaming;
  lastJob.lines = lines;
  ctl.stream(lines);
  lastJob.progress = ctl.progress;
  s.notify(`Пишем файл «${file.name}». Пауза — пробел, СТОП — Esc.`, 'success');
}

/** Обвести границы будущего письма с поднятой ручкой — видно, куда ляжет текст или рисунок. */
export function traceBounds(prepared?: Prepared) {
  const s = useApp.getState();
  if (!ctl.connected) return s.notify('Сначала подключите машину или симулятор.', 'error');
  if (ctl.progress?.running) return s.notify('Машина уже пишет. Дождитесь окончания или нажмите СТОП.', 'info');
  const p = prepared ?? currentPrepared();
  const paths = p.sections.flatMap((x) => x.paths);
  const prof = s.profiles.find((x) => x.id === s.activeProfileId) ?? s.profiles[0];
  const lines = boundsGcode(paths, sheetProfile(prof, s.doc), s.doc.sheet.h);
  if (!lines.length) return s.notify('Нечего обводить: лист пустой.', 'info');
  ctl.mode = prof.streaming;
  ctl.stream(lines);
  const b = jobBounds(paths)!;
  s.notify(`Обвожу границы ${Math.round(b.maxX - b.minX)}×${Math.round(b.maxY - b.minY)} мм, ручка поднята. Смотрите, помещается ли на листе.`, 'success');
}

export function canResume() {
  const p = lastJob.progress;
  return !!lastJob.lines && !!p && !p.running && !!p.error && !ctl.progress?.running && p.lastAcked >= 0 && p.lastAcked < lastJob.lines.length - 2;
}

/** Плата перезагрузилась после начала задания — начало листа надо задать заново, иначе продолжение ляжет со сдвигом. */
export function resumeNeedsOrigin() {
  return !!lastJob.progress && ctl.originLostSince(lastJob.progress.startedAt);
}

export function resumeAfterBreak() {
  const s = useApp.getState();
  if (!lastJob.lines) return;
  if (!ctl.connected) return s.notify('Сначала переподключите машину. Ручку не двигайте — начало координат должно совпасть.', 'error');
  if (!canResume()) return;
  if (resumeNeedsOrigin()) return s.notify('Плата перезагрузилась, и её координаты сбросились. Поставьте ручку в начало листа, нажмите «Сделать текущую точку началом» в «Пульте», затем продолжайте.', 'error');
  const prof = s.profiles.find((x) => x.id === s.activeProfileId) ?? s.profiles[0];
  // ok от GRBL — «принято в буфер», а не «нарисовано»: отступаем назад до подъёма ручки и перерисовываем штрих
  // те же команды ручки, что в задании (в тетради они выше/глубже)
  const r = resumePlan(lastJob.lines, lastJob.progress!.lastAcked, sheetProfile(prof, s.doc));
  ctl.clearProgress();
  ctl.mode = prof.streaming;
  ctl.stream(r.lines);
  lastJob.lines = r.lines;
  lastJob.progress = ctl.progress;
  s.notify('Продолжаем с места остановки', 'success');
}
