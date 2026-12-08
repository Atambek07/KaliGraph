// Редакция программы. Скорость машины зафиксирована и не настраивается.
import { penFeed, withPenFeed, type MachineProfile } from './core/gcode';

export const LOCKED: boolean = true;
/** Скорость письма и переездов, мм/мин — как в рабочем G-коде GUANGKU (быстрее GRBL всё равно не пустит: $110/$111). */
export const LOCK_F = 8000;
/** Скорость подъёма/опускания ручки по Z, мм/мин: на каждый штрих два хода Z, это главная часть времени письма. */
export const PEN_F = 2000;

/** Привести профиль машины к зафиксированной скорости. */
export function lockProfile<T extends MachineProfile>(p: T): T {
  // поворот листа живёт только на время задания — в сохранённый профиль не попадает
  const q = { ...p, drawSpeed: LOCK_F, travelSpeed: LOCK_F, useG0ForTravel: false, sheetTurn: undefined, sheetW: undefined };
  return penFeed(q) === null ? q : { ...q, ...withPenFeed(q, PEN_F) };
}