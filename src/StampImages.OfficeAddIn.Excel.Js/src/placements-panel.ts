import { deleteGlobalTarget, globalPositionLabel, isGlobalTargetStorageKey, listGlobalTargets, nameModes, saveGlobalTarget } from './placement-rules.js';
import type { GlobalTarget, NameMode, NameRule } from './placement-rules.js';
import { captureGlobalSelection, listTargets, registerSelection, removeTarget } from './workbook.js';
import type { SavedTarget } from './workbook.js';

export function mountPlacementsPanel(
  runInExcel: (action: () => Promise<void>) => Promise<boolean>,
  showStatus: (message: string, error?: boolean) => void,
): void {
  const panel = document.querySelector<HTMLDetailsElement>('#placements')!;
  const scope = document.querySelector<HTMLSelectElement>('#target-scope')!;
  const register = document.querySelector<HTMLButtonElement>('#register')!;
  const workbookPanel = document.querySelector<HTMLElement>('#workbook-target-panel')!;
  const globalPanel = document.querySelector<HTMLElement>('#global-target-panel')!;
  const targetsList = document.querySelector<HTMLUListElement>('#targets')!;
  const globalList = document.querySelector<HTMLUListElement>('#global-targets')!;
  const emptyTargets = document.querySelector<HTMLElement>('#empty-targets')!;
  const emptyGlobalTargets = document.querySelector<HTMLElement>('#empty-global-targets')!;
  const editor = document.querySelector<HTMLFormElement>('#global-target-editor')!;
  const positionLabel = document.querySelector<HTMLElement>('#global-target-position')!;
  const editorError = document.querySelector<HTMLElement>('#global-target-error')!;
  const workbook = nameRuleControls('workbook');
  const worksheet = nameRuleControls('worksheet');
  let draft: { target: GlobalTarget; editing: boolean } | undefined;

  function refresh() {
    const globalScope = scope.value === 'global';
    workbookPanel.hidden = globalScope;
    globalPanel.hidden = !globalScope;
    if (!panel.open) return;
    if (globalScope) showGlobalTargets();
    else void runInExcel(async () => showWorkbookTargets(await listTargets()));
  }

  register.addEventListener('click', () => {
    const globalScope = scope.value === 'global';
    void runInExcel(async () => {
      if (globalScope) {
        const { position, workbookName, worksheetName } = await captureGlobalSelection();
        openEditor({
          id: crypto.randomUUID(), position,
          workbook: defaultRule(workbookName), worksheet: defaultRule(worksheetName),
        }, false);
      } else {
        showWorkbookTargets(await registerSelection());
        showStatus('選択位置をこのブックに登録しました。');
      }
    });
  });
  scope.addEventListener('change', refresh);
  panel.addEventListener('toggle', refresh);
  window.addEventListener('storage', ({ key }) => {
    if (panel.open && scope.value === 'global' && (key === null || isGlobalTargetStorageKey(key))) showGlobalTargets();
  });
  editor.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!draft) return;
    try {
      saveGlobalTarget({ ...draft.target, workbook: workbook.read(), worksheet: worksheet.read() }, draft.editing);
      closeEditor();
      showGlobalTargets();
      showStatus('グローバルの配置先ルールを保存しました。');
    } catch (error) {
      editorError.textContent = error instanceof Error ? error.message : 'ルールを保存できませんでした。';
      editorError.hidden = false;
    }
  });
  editor.addEventListener('input', () => { editorError.hidden = true; });
  document.querySelector('#global-target-cancel')!.addEventListener('click', closeEditor);
  refresh();

  function showWorkbookTargets(targets: SavedTarget[]): void {
    emptyTargets.hidden = targets.length > 0;
    targetsList.replaceChildren(...targets.map((target) => {
      const item = document.createElement('li');
      const label = document.createElement('span');
      label.textContent = `${target.sheetName} / ${target.label}`;
      const remove = actionButton('削除', `${label.textContent} の登録を削除`, () => void runInExcel(async () => {
        showWorkbookTargets(await removeTarget(target));
        showStatus('配置先の登録を削除しました。');
      }));
      remove.setAttribute('data-excel', '');
      item.append(label, remove);
      return item;
    }));
  }

  function showGlobalTargets(): void {
    const targets = listGlobalTargets();
    emptyGlobalTargets.hidden = targets.length > 0;
    globalList.replaceChildren(...targets.map((target) => {
      const label = globalPositionLabel(target.position);
      const item = document.createElement('li');
      const summary = document.createElement('div');
      summary.className = 'target-summary';
      const position = document.createElement('span');
      position.textContent = label;
      summary.append(position, ruleSummary('ブック名', target.workbook), ruleSummary('シート名', target.worksheet));

      const actions = document.createElement('div');
      actions.className = 'target-actions';
      actions.append(
        actionButton('編集', `${label} のルールを編集`, () => openEditor(target, true)),
        actionButton('削除', `${label} のグローバル登録を削除`, () => {
          try {
            deleteGlobalTarget(target.id);
            if (draft?.target.id === target.id) closeEditor();
            showGlobalTargets();
            showStatus('グローバルの配置先を削除しました。');
          } catch (error) {
            showStatus(error instanceof Error ? error.message : '配置先を削除できませんでした。', true);
          }
        }),
      );
      item.append(summary, actions);
      return item;
    }));
  }

  function openEditor(target: GlobalTarget, editing: boolean): void {
    draft = { target, editing };
    positionLabel.textContent = `配置先 ${globalPositionLabel(target.position)}`;
    workbook.write(target.workbook);
    worksheet.write(target.worksheet);
    editorError.hidden = true;
    editor.hidden = false;
    workbook.focus();
  }

  function closeEditor(): void {
    draft = undefined;
    editor.hidden = true;
    register.focus();
  }
}

function nameRuleControls(name: 'workbook' | 'worksheet') {
  const mode = document.querySelector<HTMLSelectElement>(`#${name}-mode`)!;
  const pattern = document.querySelector<HTMLInputElement>(`#${name}-pattern`)!;
  const label = pattern.closest('label')!;
  mode.replaceChildren(...Object.entries(nameModes).map(([value, text]) => new Option(text, value)));
  mode.addEventListener('change', updatePattern);

  function updatePattern() {
    const anyName = mode.value === 'all';
    label.hidden = anyName;
    pattern.disabled = anyName;
    pattern.required = !anyName;
  }

  return {
    read(): NameRule {
      const value = mode.value as NameMode;
      return { mode: value, pattern: value === 'all' ? '' : pattern.value };
    },
    write(rule: NameRule): void {
      mode.value = rule.mode;
      pattern.value = rule.pattern;
      updatePattern();
    },
    focus(): void { mode.focus(); },
  };
}

function defaultRule(name: string): NameRule {
  return { mode: name ? 'equals' : 'all', pattern: name };
}

function ruleSummary(label: string, rule: NameRule): HTMLElement {
  const summary = document.createElement('span');
  summary.className = 'hint';
  summary.textContent = rule.mode === 'all' ? `${label}　すべて` : `${label}　${nameModes[rule.mode]} ${rule.pattern}`;
  return summary;
}

function actionButton(text: string, label: string, onClick: () => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = text;
  button.setAttribute('aria-label', label);
  button.addEventListener('click', onClick);
  return button;
}
