import { createStampPng, renderStamp } from '../../StampImages.Core.Js/src/index.js';
import type { Stamp, StampEffect } from '../../StampImages.Core.Js/src/index.js';
import { listGlobalTargets } from './placement-rules.js';
import { mountPlacementsPanel } from './placements-panel.js';
import { stampSavedTargets, stampSelection } from './workbook.js';
import type { Placement, StampImage } from './workbook.js';
import './styles.css';

const form = document.querySelector<HTMLFormElement>('#settings')!;
const canvas = document.querySelector<HTMLCanvasElement>('#stamp')!;
const status = document.querySelector<HTMLElement>('#status')!;
const hostStatus = document.querySelector<HTMLElement>('#host-status')!;
const dateFields = document.querySelector<HTMLElement>('#date-fields')!;
const manualDate = document.querySelector<HTMLElement>('#manual-date')!;
const textFields = document.querySelector<HTMLElement>('#text-fields')!;
const download = document.querySelector<HTMLAnchorElement>('#download')!;
const copy = document.querySelector<HTMLButtonElement>('#copy')!;
const preferencesKey = 'stampImages.excel.preferences.v1';
let excelAvailable = false;
let excelBusy = false;

input('date').value = localDate();
restorePreferences();
refreshPreview();

form.addEventListener('submit', (event) => event.preventDefault());
form.addEventListener('input', () => {
  savePreferences();
  refreshPreview();
});
download.addEventListener('click', (event) => {
  if (!refreshPreview()) event.preventDefault();
});
copy.addEventListener('click', async () => {
  copy.disabled = true;
  try {
    if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) throw new Error('Clipboard unavailable');
    // Give ClipboardItem a promise so WebKit still sees the original click as user activation.
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': createStampPng(readStamp()) })]);
    showStatus('PNG をコピーしました。Excel に貼り付けできます。');
  } catch {
    showStatus('PNG をコピーできませんでした。「PNG を保存」から画像を取得できます。', true);
  } finally {
    copy.disabled = false;
  }
});

const officeReady = typeof Office === 'undefined' ? Promise.resolve(false) : Office.onReady().then(({ host }) => {
  return host === Office.HostType.Excel && Office.context.requirements.isSetSupported('ExcelApi', '1.14');
}).catch(() => false);

if (typeof Office !== 'undefined') {
  Office.actions.associate('stampSelection', (event: Office.AddinCommands.Event) => runCommand(event, placeSelected));
  Office.actions.associate('stampCells', (event: Office.AddinCommands.Event) => runCommand(event, () => placeSelected(true)));
  Office.actions.associate('stampSavedTargets', (event: Office.AddinCommands.Event) => runCommand(event, placeRegistered));
}

void officeReady.then((available) => {
  excelAvailable = available;
  updateExcelControls();
  hostStatus.hidden = available;
  hostStatus.textContent = '押印と配置先の登録は、対応する Excel でアドインを開くと使えます。';
  if (available) mountPlacementsPanel(runInExcel, showStatus);
});

document.querySelector('#insert')!.addEventListener('click', () => void runInExcel(placeSelected));
document.querySelector('#batch')!.addEventListener('click', () => void runInExcel(placeRegistered));

async function placeSelected(cellsOnly = false): Promise<void> {
  await stampSelection(getStampImage(), readPlacement(), number('size'), cellsOnly);
  showStatus('選択位置に押印しました。');
}

async function placeRegistered(): Promise<void> {
  const { inserted, skipped } = await stampSavedTargets(getStampImage(), readPlacement(), number('size'), listGlobalTargets());
  if (skipped) {
    showStatus(`${inserted} 件に押印しました。見つからないか表示されていない配置先が ${skipped} 件あります。`, true);
  } else {
    showStatus(`${inserted} 件の登録先に押印しました。`);
  }
}

async function runInExcel(action: () => Promise<void>): Promise<boolean> {
  if (!(await officeReady)) return false;
  if (excelBusy) {
    showStatus('Excel の処理が終わってから、もう一度実行してください。', true);
    return false;
  }
  excelBusy = true;
  updateExcelControls();
  try {
    await action();
    return true;
  } catch (error) {
    showStatus(error instanceof Error ? error.message : 'Excel の処理を完了できませんでした。', true);
    return false;
  } finally {
    excelBusy = false;
    updateExcelControls();
  }
}

async function runCommand(event: Office.AddinCommands.Event, action: () => Promise<void>): Promise<void> {
  try {
    if (!(await runInExcel(action)) || status.dataset.error === 'true') {
      await Office.addin.showAsTaskpane();
    }
  } finally {
    event.completed();
  }
}

function updateExcelControls(): void {
  for (const control of document.querySelectorAll<HTMLButtonElement>('button[data-excel]')) {
    control.disabled = !excelAvailable || excelBusy;
  }
}

function showStatus(message: string, error = false): void {
  status.textContent = message;
  status.dataset.error = String(error);
}

function refreshPreview(): boolean {
  const stamp = readStamp();
  dateFields.hidden = stamp.kind !== 'three-area-circle';
  textFields.hidden = !dateFields.hidden;
  manualDate.hidden = input('today').checked;
  input('size').disabled = readPlacement() === 'fit';
  try {
    download.href = drawPreview(stamp);
    return true;
  } catch (error) {
    download.removeAttribute('href');
    showStatus(error instanceof Error ? error.message : '印影を生成できませんでした。', true);
    return false;
  }
}

function drawPreview(stamp: Stamp): string {
  renderStamp(stamp, canvas);
  return canvas.toDataURL('image/png');
}

function getStampImage(): StampImage {
  const dataUrl = drawPreview(readStamp());
  const prefix = 'data:image/png;base64,';
  if (!dataUrl.startsWith(prefix)) throw new Error('印影を PNG に変換できませんでした。');
  download.href = dataUrl;
  return { base64: dataUrl.slice(prefix.length), width: canvas.width, height: canvas.height };
}

function readStamp(): Stamp {
  const kind = read('kind');
  const effects: StampEffect[] = [];
  if (input('grunge').checked) effects.push('grunge');
  if (input('noise').checked) effects.push('noise');
  const shared = {
    color: read('color'),
    edge: read('edge') === 'double' ? 'double' as const : 'single' as const,
    filled: input('filled').checked,
    rotation: number('rotation'),
    fontFamily: read('font') === 'mincho' ? '"Yu Mincho", "Hiragino Mincho ProN", serif' : undefined,
    effects,
    seed: 25,
  };
  if (kind === 'three-area-circle') {
    const date = input('today').checked ? localDate() : read('date');
    return {
      ...shared,
      kind,
      topText: { value: read('topText'), size: number('topTextSize') },
      middleText: { value: date.replaceAll('-', '.'), size: number('middleTextSize') },
      bottomText: { value: read('bottomText'), size: number('bottomTextSize') },
    };
  }
  return {
    ...shared,
    kind: kind === 'rectangle' ? 'rectangle' : 'circle',
    text: { value: read('text'), size: number('textSize') },
    orientation: read('orientation') === 'vertical' ? 'vertical' : 'horizontal',
  };
}

function readPlacement(): Placement {
  const value = read('placement');
  return value === 'fit' || value === 'fixed' ? value : 'auto';
}

function localDate(): string {
  const day = new Date();
  const month = String(day.getMonth() + 1).padStart(2, '0');
  const date = String(day.getDate()).padStart(2, '0');
  return `${day.getFullYear()}-${month}-${date}`;
}

function read(name: string): string {
  return (form.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement).value;
}

function input(name: string): HTMLInputElement {
  return form.elements.namedItem(name) as HTMLInputElement;
}

function number(name: string): number {
  const control = input(name);
  const value = Number.isFinite(control.valueAsNumber) ? control.valueAsNumber : Number(control.defaultValue);
  return Math.max(Number(control.min), Math.min(Number(control.max), value));
}

function savePreferences(): void {
  const fields = [...form.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[name]')];
  const entries = fields.map((field) => [field.name, field instanceof HTMLInputElement && field.type === 'checkbox'
    ? field.checked : field.value]);
  try {
    localStorage.setItem(preferencesKey, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // Storage can be unavailable in browser sessions that restrict embedded documents.
  }
}

function restorePreferences(): void {
  try {
    const values: unknown = JSON.parse(localStorage.getItem(preferencesKey) ?? 'null');
    if (!values || typeof values !== 'object') return;
    for (const field of form.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[name]')) {
      const value = (values as Record<string, unknown>)[field.name];
      if (field instanceof HTMLInputElement && field.type === 'checkbox') {
        if (typeof value === 'boolean') field.checked = value;
      } else if (typeof value === 'string') {
        if (field instanceof HTMLSelectElement && ![...field.options].some((option) => option.value === value)) continue;
        field.value = field instanceof HTMLInputElement && field.maxLength >= 0 ? value.slice(0, field.maxLength) : value;
      }
    }
  } catch {
    // Use the controls' defaults if no stored preferences are available.
  }
}
