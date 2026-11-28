import { randomBytes } from 'node:crypto';
import * as vscode from 'vscode';
import { renderCardHtml, type CardContent } from './cardHtml';

/** بطاقة عائمة بجانب المحرر دون سحب التركيز، وتُغلق تلقائياً. لوحة واحدة فقط في كل مرة. */
export class CardPresenter implements vscode.Disposable {
  private panel: vscode.WebviewPanel | undefined;
  private closeTimer: NodeJS.Timeout | undefined;

  /** مع onDone تبقى البطاقة (بلا إغلاق تلقائي) حتى يضغط المستخدم زر التأكيد. */
  show(content: CardContent, seconds: number, onDone?: () => void): void {
    this.dispose();
    const panel = vscode.window.createWebviewPanel(
      'azkarCard',
      content.title,
      { viewColumn: vscode.ViewColumn.Beside, preserveFocus: true },
      { enableScripts: onDone !== undefined, retainContextWhenHidden: false, localResourceRoots: [] },
    );
    const nonce = randomBytes(16).toString('base64');
    panel.webview.html = renderCardHtml(content, seconds, nonce, panel.webview.cspSource);
    panel.onDidDispose(() => {
      if (this.panel === panel) this.panel = undefined;
      this.clearTimer();
    });
    if (onDone) {
      panel.webview.onDidReceiveMessage((message: unknown) => {
        if (typeof message === 'object' && message !== null && (message as { type?: unknown }).type === 'done') {
          panel.dispose();
          onDone();
        }
      });
    }
    this.panel = panel;
    if (!onDone) this.closeTimer = setTimeout(() => panel.dispose(), seconds * 1000);
  }

  private clearTimer(): void {
    if (this.closeTimer) clearTimeout(this.closeTimer);
    this.closeTimer = undefined;
  }

  dispose(): void {
    this.clearTimer();
    const panel = this.panel;
    this.panel = undefined;
    panel?.dispose();
  }
}
