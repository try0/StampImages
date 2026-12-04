import { isRangePosition, matchesName } from './placement-rules.js';
import type { GlobalPosition, GlobalTarget, RangePosition } from './placement-rules.js';

export type Placement = 'auto' | 'fit' | 'fixed';

export interface StampImage {
  base64: string;
  width: number;
  height: number;
}

interface Bounds {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface TargetLocation {
  sheetId: string;
  sheetName: string;
  label: string;
}

type CellTarget = TargetLocation & RangePosition;
type ShapeTarget = TargetLocation & { kind: 'shape'; shapeId: string };
export type SavedTarget = CellTarget | ShapeTarget;

interface Selection {
  sheet: Excel.Worksheet;
  target: SavedTarget;
  bounds: Bounds;
  shapeLevel?: number;
}

const settingsKey = 'stampImages.placements.v1';
const boundsFields = 'left,top,width,height';

export function supportsShapeSelection(): boolean {
  return Office.context.requirements.isSetSupported('ExcelApi', '1.19');
}

export async function stampSelection(image: StampImage, placement: Placement, size: number, cellsOnly = false): Promise<void> {
  await Excel.run(async (context) => {
    const { sheet, target, bounds } = await getSelection(context, cellsOnly);
    if (!canPlace(bounds)) throw new Error('幅と高さがあるセル範囲または図形を選んでください。');
    insertImage(sheet, image, bounds, target.kind, placement, size);
    await context.sync();
  });
}

export async function listTargets(): Promise<SavedTarget[]> {
  return Excel.run(readTargets);
}

export async function registerSelection(): Promise<SavedTarget[]> {
  return Excel.run(async (context) => {
    const target = await getRegistrationTarget(context);
    const targets = await readTargets(context);
    if (targets.some((item) => targetKey(item) === targetKey(target))) {
      throw new Error('この選択位置はすでに登録されています。');
    }
    return writeTargets(context, [...targets, target]);
  });
}

export async function captureGlobalSelection(): Promise<{ position: GlobalPosition; workbookName: string; worksheetName: string }> {
  return Excel.run(async (context) => {
    const { workbook } = context;
    workbook.load('name');
    const target = await getRegistrationTarget(context);
    const position: GlobalPosition = target.kind === 'shape' ? { kind: 'shape', shapeName: target.label } : {
      kind: 'range', label: target.label, row: target.row, column: target.column, rows: target.rows, columns: target.columns,
    };
    return { position, workbookName: workbook.name, worksheetName: target.sheetName };
  });
}

export async function removeTarget(target: SavedTarget): Promise<SavedTarget[]> {
  return Excel.run(async (context) => {
    const targets = await readTargets(context);
    const key = targetKey(target);
    return writeTargets(context, targets.filter((item) => targetKey(item) !== key));
  });
}

export async function stampSavedTargets(
  image: StampImage, placement: Placement, size: number, globalTargets: readonly GlobalTarget[],
): Promise<{ inserted: number; skipped: number }> {
  return Excel.run(async (context) => {
    const { workbook } = context;
    const sheet = workbook.worksheets.getActiveWorksheet();
    workbook.load('name');
    sheet.load('id,name');
    const saved = await readTargets(context);
    const targets = [
      ...saved.filter((item) => item.sheetId === sheet.id),
      ...globalTargets.filter((item) => matchesName(workbook.name, item.workbook) && matchesName(sheet.name, item.worksheet))
        .map((item) => item.position),
    ];
    if (!targets.length) throw new Error('このブックとシートに適用される配置先がありません。');

    const locations = targets.map((target) => {
      if (target.kind === 'shape') {
        const location = sheet.shapes.getItemOrNullObject('shapeId' in target ? target.shapeId : target.shapeName);
        location.load(`${boundsFields},id`);
        return { kind: target.kind, location };
      }
      const location = sheet.getRangeByIndexes(target.row, target.column, target.rows, target.columns);
      location.load(boundsFields);
      return { kind: target.kind, location, key: `range:${target.row},${target.column},${target.rows},${target.columns}` };
    });
    await context.sync();

    const stamped = new Set<string>();
    let skipped = 0;
    for (const item of locations) {
      if (item.location.isNullObject || !canPlace(item.location)) {
        skipped++;
        continue;
      }
      const key = item.kind === 'shape' ? `shape:${item.location.id}` : item.key;
      if (stamped.has(key)) continue;
      insertImage(sheet, image, item.location, item.kind, placement, size);
      stamped.add(key);
    }
    if (stamped.size) await context.sync();
    return { inserted: stamped.size, skipped };
  });
}

async function getRegistrationTarget(context: Excel.RequestContext): Promise<SavedTarget> {
  const { target, bounds, shapeLevel } = await getSelection(context, false);
  if (!canPlace(bounds)) throw new Error('幅と高さがあるセル範囲または図形を選んでください。');
  if (shapeLevel) throw new Error('配置先に登録する場合は図形のグループ全体を選んでください。');
  return target;
}

async function getSelection(context: Excel.RequestContext, cellsOnly: boolean): Promise<Selection> {
  const { workbook } = context;
  if (!cellsOnly && supportsShapeSelection()) {
    const shape = workbook.getActiveShapeOrNullObject();
    shape.load(`${boundsFields},id,name,level`);
    const sheet = workbook.worksheets.getActiveWorksheet();
    sheet.load('id,name');
    await context.sync();
    if (!shape.isNullObject) {
      return {
        sheet,
        bounds: shape,
        shapeLevel: shape.level,
        target: { kind: 'shape', sheetId: sheet.id, sheetName: sheet.name, shapeId: shape.id, label: shape.name },
      };
    }
  }

  let range = workbook.getSelectedRange();
  const sheet = range.worksheet;
  sheet.load('id,name');
  loadRange(range);
  try {
    await context.sync();
  } catch (error) {
    if (hasErrorCode(error, 'InvalidSelection')) throw new Error('連続したセル範囲を一つ選んでください。');
    throw error;
  }
  if (range.rowCount === 1 && range.columnCount === 1) {
    const merged = range.getMergedAreasOrNullObject();
    merged.load('areaCount');
    await context.sync();
    if (!merged.isNullObject) {
      range = merged.areas.getItemAt(0);
      loadRange(range);
      await context.sync();
    }
  }
  return {
    sheet,
    bounds: range,
    target: {
      kind: 'range',
      sheetId: sheet.id,
      sheetName: sheet.name,
      label: range.address.slice(range.address.lastIndexOf('!') + 1).replaceAll('$', ''),
      row: range.rowIndex,
      column: range.columnIndex,
      rows: range.rowCount,
      columns: range.columnCount,
    },
  };
}

function loadRange(range: Excel.Range): void {
  range.load(`${boundsFields},address,rowIndex,columnIndex,rowCount,columnCount`);
}

function insertImage(sheet: Excel.Worksheet, image: StampImage, bounds: Bounds,
  kind: SavedTarget['kind'], placement: Placement, size: number): void {
  const ratio = bounds.height / bounds.width;
  const nearSquare = ratio > Math.tan(27 * Math.PI / 180) && ratio < Math.tan(63 * Math.PI / 180);
  const fit = placement === 'fit' || (placement === 'auto'
    && (kind === 'shape' || (bounds.width > 45 && bounds.height > 45 && nearSquare)));
  const scale = fit ? Math.min(bounds.width / image.width, bounds.height / image.height)
    : size / Math.max(image.width, image.height);
  const width = image.width * scale;
  const height = image.height * scale;

  const stamp = sheet.shapes.addImage(image.base64);
  stamp.lockAspectRatio = false;
  stamp.width = width;
  stamp.height = height;
  stamp.left = Math.max(0, bounds.left + Math.max(0, (bounds.width - width) / 2));
  stamp.top = Math.max(0, bounds.top + Math.max(0, (bounds.height - height) / 2));
  stamp.lockAspectRatio = true;
  stamp.placement = 'OneCell';
  stamp.altTextTitle = 'StampImages の印影';
}

async function readTargets(context: Excel.RequestContext): Promise<SavedTarget[]> {
  const setting = context.workbook.settings.getItemOrNullObject(settingsKey);
  setting.load('value');
  await context.sync();
  if (setting.isNullObject) return [];
  const value: unknown = setting.value;
  return Array.isArray(value) ? value.filter(isSavedTarget) : [];
}

async function writeTargets(context: Excel.RequestContext, targets: SavedTarget[]): Promise<SavedTarget[]> {
  context.workbook.settings.add(settingsKey, targets);
  await context.sync();
  return targets;
}

function targetKey(target: SavedTarget): string {
  const location = target.kind === 'shape' ? [target.shapeId] : [target.row, target.column, target.rows, target.columns];
  return JSON.stringify([target.sheetId, target.kind, ...location]);
}

function isSavedTarget(value: unknown): value is SavedTarget {
  if (!value || typeof value !== 'object') return false;
  const target = value as Partial<SavedTarget>;
  if (typeof target.sheetId !== 'string' || typeof target.sheetName !== 'string' || typeof target.label !== 'string') {
    return false;
  }
  if (target.kind === 'shape') return typeof target.shapeId === 'string' && target.shapeId.length > 0;
  return isRangePosition(target);
}

function canPlace(bounds: Bounds): boolean {
  return bounds.width > 0 && bounds.height > 0;
}

function hasErrorCode(error: unknown, code: string): boolean {
  return !!error && typeof error === 'object' && 'code' in error && error.code === code;
}
