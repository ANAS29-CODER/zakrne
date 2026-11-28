import type { Dhikr } from '../core/catalog';

const ESCAPES: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ESCAPES[char] ?? char);
}

export interface CardContent {
  readonly kind: 'dhikr' | 'prayer';
  readonly title: string;
  readonly body: string;
  readonly footer?: string;
  /** نص زر التأكيد. إن وُجد تبقى البطاقة حتى يضغط المستخدم. */
  readonly action?: string;
}

export function dhikrCard(dhikr: Dhikr): CardContent {
  return {
    kind: 'dhikr',
    title: 'ذكر',
    body: dhikr.text,
    footer: [dhikr.repeat && dhikr.repeat > 1 ? `يُكرَّر ${dhikr.repeat} مرات` : '', dhikr.source]
      .filter(Boolean)
      .join(' · '),
  };
}

/** بطاقة بلا سكربتات خارجية؛ السكربت الوحيد مختوم بـ nonce لإغلاق العد التنازلي. */
export function renderCardHtml(content: CardContent, seconds: number, nonce: string, cspSource: string): string {
  const accent = content.kind === 'prayer' ? 'var(--vscode-charts-green)' : 'var(--vscode-charts-blue)';
  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${cspSource} 'nonce-${nonce}'; script-src 'nonce-${nonce}';">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style nonce="${nonce}">
  body { margin: 0; padding: 24px; font-family: var(--vscode-font-family); color: var(--vscode-foreground); background: var(--vscode-editor-background); }
  .card { max-width: 640px; margin: 8vh auto 0; padding: 28px 32px; border-radius: 14px; border: 1px solid var(--vscode-widget-border, var(--vscode-panel-border)); border-top: 4px solid ${accent}; background: var(--vscode-editorWidget-background); box-shadow: 0 6px 24px rgba(0,0,0,.25); }
  h1 { margin: 0 0 14px; font-size: 1rem; font-weight: 600; opacity: .8; }
  p { margin: 0; font-size: 1.5rem; line-height: 2.1; white-space: pre-wrap; }
  .footer { margin-top: 18px; font-size: .85rem; opacity: .7; }
  button { margin-top: 18px; padding: 8px 22px; font: inherit; font-size: 1rem; border: 0; border-radius: 6px; cursor: pointer; color: var(--vscode-button-foreground); background: var(--vscode-button-background); }
  button:hover { background: var(--vscode-button-hoverBackground); }
  .bar { height: 3px; margin-top: 20px; background: ${accent}; transform-origin: right; animation: shrink ${seconds}s linear forwards; }
  @keyframes shrink { to { transform: scaleX(0); } }
  @media (prefers-reduced-motion: reduce) { .bar { animation: none; } }
</style>
</head>
<body>
<main class="card" role="alert" aria-live="polite">
  <h1>${escapeHtml(content.title)}</h1>
  <p>${escapeHtml(content.body)}</p>
  ${content.footer ? `<div class="footer">${escapeHtml(content.footer)}</div>` : ''}
  ${content.action ? `<button id="done" type="button">${escapeHtml(content.action)}</button>` : '<div class="bar" aria-hidden="true"></div>'}
</main>
${content.action ? `<script nonce="${nonce}">
  const vscode = acquireVsCodeApi();
  const done = document.getElementById('done');
  done.addEventListener('click', () => vscode.postMessage({ type: 'done' }));
  done.focus();
</script>` : ''}
</body>
</html>`;
}
