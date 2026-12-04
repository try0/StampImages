import { renderStamp } from '../src/index.js';
import type { Stamp, StampEffect } from '../src/index.js';
import './style.css';

const form = document.querySelector<HTMLFormElement>('#settings')!;
const dateFields = document.querySelector<HTMLElement>('#date-fields')!;
const singleFields = document.querySelector<HTMLElement>('#single-fields')!;
const canvas = document.querySelector<HTMLCanvasElement>('#stamp')!;
const download = document.querySelector<HTMLAnchorElement>('#download')!;
const error = document.querySelector<HTMLElement>('#error')!;

const today = new Date();
const month = String(today.getMonth() + 1).padStart(2, '0');
const day = String(today.getDate()).padStart(2, '0');
form.querySelector<HTMLInputElement>('[name="middleText"]')!.value = `${today.getFullYear()}.${month}.${day}`;

form.addEventListener('submit', (event) => event.preventDefault());
form.addEventListener('input', updatePreview);
updatePreview();

function updatePreview(): void {
  const data = new FormData(form);
  const read = (name: string) => String(data.get(name) ?? '');
  const kind = read('kind');
  dateFields.hidden = kind !== 'three-area-circle';
  singleFields.hidden = !dateFields.hidden;

  const effects: StampEffect[] = [];
  if (data.has('grunge')) effects.push('grunge');
  if (data.has('noise')) effects.push('noise');
  const common = {
    color: read('color'),
    edge: read('edge') === 'double' ? 'double' as const : 'single' as const,
    filled: data.has('filled'),
    effects,
    seed: 25,
  };
  const stamp: Stamp = kind === 'three-area-circle' ? {
    ...common,
    kind,
    topText: read('topText'),
    middleText: read('middleText'),
    bottomText: read('bottomText'),
  } : {
    ...common,
    kind: kind === 'rectangle' ? 'rectangle' : 'circle',
    text: { value: read('text'), size: 52 },
    orientation: read('orientation') === 'vertical' ? 'vertical' : 'horizontal',
  };

  try {
    renderStamp(stamp, canvas);
    download.href = canvas.toDataURL('image/png');
    error.hidden = true;
  } catch (cause) {
    download.removeAttribute('href');
    error.textContent = cause instanceof Error ? cause.message : String(cause);
    error.hidden = false;
  }
}
