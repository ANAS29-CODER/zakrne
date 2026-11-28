import * as vscode from 'vscode';
import { PRAYER_LABELS, type PrayerEvent } from '../core/types';

export function formatRemaining(ms: number): string {
  const totalMinutes = Math.max(0, Math.ceil(ms / 60_000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes} د`;
  return `${hours}:${String(minutes).padStart(2, '0')} س`;
}

export class StatusBarView implements vscode.Disposable {
  private readonly item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 0);

  constructor() {
    this.item.command = 'azkar.showTimes';
  }

  setEnabled(enabled: boolean): void {
    if (enabled) this.item.show();
    else this.item.hide();
  }

  update(next: PrayerEvent | undefined, nowMs: number): void {
    if (!next) {
      this.item.text = '$(clock) ذكرني';
      this.item.tooltip = 'حدّد موقعك لعرض مواقيت الصلاة';
      return;
    }
    this.item.text = `$(clock) ${PRAYER_LABELS[next.prayer]} بعد ${formatRemaining(next.at.getTime() - nowMs)}`;
    this.item.tooltip = `${PRAYER_LABELS[next.prayer]} — ${next.at.toLocaleTimeString('ar', { hour: '2-digit', minute: '2-digit' })}`;
  }

  dispose(): void {
    this.item.dispose();
  }
}
