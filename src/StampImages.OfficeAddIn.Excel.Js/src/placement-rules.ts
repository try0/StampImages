export const nameModes = {
  all: 'すべて',
  equals: '一致',
  contains: '含む',
  startsWith: 'はじまる',
  endsWith: '終わる',
  regex: '正規表現に一致',
} as const;

export type NameMode = keyof typeof nameModes;

export interface NameRule {
  mode: NameMode;
  pattern: string;
}

export interface RangePosition {
  kind: 'range';
  row: number;
  column: number;
  rows: number;
  columns: number;
}

export type GlobalPosition = (RangePosition & { label: string }) | { kind: 'shape'; shapeName: string };

export interface GlobalTarget {
  id: string;
  position: GlobalPosition;
  workbook: NameRule;
  worksheet: NameRule;
}

const storagePrefix = 'stampImages.excel.globalPlacement.v1.';

export function matchesName(name: string, { mode, pattern }: NameRule): boolean {
  if (mode === 'all') return true;
  if (mode === 'regex') return new RegExp(pattern, 'iu').test(name);

  const actual = name.toLowerCase();
  const expected = pattern.toLowerCase();
  switch (mode) {
    case 'equals': return actual === expected;
    case 'contains': return actual.includes(expected);
    case 'startsWith': return actual.startsWith(expected);
    case 'endsWith': return actual.endsWith(expected);
  }
}

export function validateNameRule({ mode, pattern }: NameRule, label: string): void {
  if (mode !== 'all' && pattern.length === 0) throw new Error(`${label}の条件を入力してください。`);
  if (mode === 'regex') {
    try {
      new RegExp(pattern, 'iu');
    } catch {
      throw new Error(`${label}の正規表現を確認してください。`);
    }
  }
}

export function listGlobalTargets(): GlobalTarget[] {
  try {
    return Object.keys(localStorage).filter(isGlobalTargetStorageKey).flatMap((key) => {
      const target = readGlobalTarget(localStorage.getItem(key), key.slice(storagePrefix.length));
      return target ? [target] : [];
    }).sort((a, b) => globalPositionLabel(a.position).localeCompare(globalPositionLabel(b.position), 'ja', { numeric: true }));
  } catch {
    return [];
  }
}

export function saveGlobalTarget(target: GlobalTarget, editing: boolean): void {
  validateNameRule(target.workbook, 'ブック名');
  validateNameRule(target.worksheet, 'シート名');
  const key = storagePrefix + target.id;
  try {
    if (!editing || localStorage.getItem(key) !== null) {
      localStorage.setItem(key, JSON.stringify(target));
      return;
    }
  } catch {
    throw new Error('グローバルの配置先をこの Excel 環境に保存できませんでした。');
  }
  throw new Error('この配置先はすでに削除されています。');
}

export function deleteGlobalTarget(id: string): void {
  try {
    localStorage.removeItem(storagePrefix + id);
  } catch {
    throw new Error('グローバルの配置先を削除できませんでした。');
  }
}

export function isGlobalTargetStorageKey(key: string | null): boolean {
  return key?.startsWith(storagePrefix) ?? false;
}

export function globalPositionLabel(position: GlobalPosition): string {
  return position.kind === 'shape' ? position.shapeName : position.label;
}

export function isRangePosition(value: unknown): value is RangePosition {
  if (!value || typeof value !== 'object') return false;
  const position = value as Partial<RangePosition>;
  return position.kind === 'range' && validSpan(position.row, position.rows, 1048576)
    && validSpan(position.column, position.columns, 16384);
}

function readGlobalTarget(text: string | null, id: string): GlobalTarget | undefined {
  if (text === null) return;
  try {
    const value = JSON.parse(text) as Partial<GlobalTarget> | null;
    if (value?.id === id && isGlobalPosition(value.position) && isNameRule(value.workbook) && isNameRule(value.worksheet)) {
      return { id, position: value.position, workbook: value.workbook, worksheet: value.worksheet };
    }
  } catch {
    // A damaged entry should not affect the other rules.
  }
}

function isNameRule(value: unknown): value is NameRule {
  if (!value || typeof value !== 'object') return false;
  const rule = value as Partial<NameRule>;
  if (typeof rule.mode !== 'string' || !Object.hasOwn(nameModes, rule.mode) || typeof rule.pattern !== 'string') return false;
  validateNameRule({ mode: rule.mode, pattern: rule.pattern }, '名前');
  return true;
}

function isGlobalPosition(value: unknown): value is GlobalPosition {
  if (!value || typeof value !== 'object') return false;
  const position = value as Partial<GlobalPosition>;
  if (position.kind === 'shape') return typeof position.shapeName === 'string' && position.shapeName.length > 0;
  return position.kind === 'range' && typeof position.label === 'string' && isRangePosition(position);
}

function validSpan(start: number | undefined, count: number | undefined, limit: number): boolean {
  return typeof start === 'number' && typeof count === 'number' && Number.isInteger(start)
    && Number.isInteger(count) && start >= 0 && count > 0 && start + count <= limit;
}
