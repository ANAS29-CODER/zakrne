import * as vscode from 'vscode';
import type { Controller } from './controller';
import { parseCoordinates } from './core/coordinates';
import type { AudioService } from './services/audioService';
import type { ContentService } from './services/contentService';

const CONFIG_TARGET = vscode.ConfigurationTarget.Global;

export function registerCommands(
  context: vscode.ExtensionContext,
  controller: Controller,
  audio: AudioService,
  content: ContentService,
): void {
  const register = (id: string, handler: () => unknown): void => {
    context.subscriptions.push(vscode.commands.registerCommand(id, handler));
  };

  register('azkar.showTimes', () => controller.showTimes());
  register('azkar.showDhikr', () => controller.showDhikr());
  register('azkar.stopSound', () => controller.stopSound());
  register('azkar.testAdhan', () => controller.testAdhan());
  register('azkar.testDhikr', () => controller.testDhikrLater());
  register('azkar.detectLocation', () => controller.detectLocation(true));
  register('azkar.openSettings', () =>
    vscode.commands.executeCommand('workbench.action.openSettings', '@ext:' + context.extension.id),
  );

  register('azkar.setInterval', async () => {
    const input = await vscode.window.showInputBox({
      title: 'الفاصل بين الأذكار',
      prompt: 'عدد الدقائق (من 5 إلى 720). الافتراضي 15.',
      value: String(vscode.workspace.getConfiguration('azkar').get<number>('reminder.intervalMinutes', 15)),
      validateInput: (v) => {
        const n = Number(v);
        return Number.isInteger(n) && n >= 5 && n <= 720 ? undefined : 'أدخل رقماً صحيحاً بين 5 و720';
      },
    });
    if (!input) return;
    await vscode.workspace
      .getConfiguration('azkar')
      .update('reminder.intervalMinutes', Number(input), CONFIG_TARGET);
  });

  register('azkar.setManualLocation', async () => {
    const input = await vscode.window.showInputBox({
      title: 'الموقع اليدوي',
      prompt: 'أدخل خط العرض وخط الطول مفصولين بفاصلة، مثال: 21.42, 39.83',
      validateInput: (value) => (parseCoordinates(value) ? undefined : 'صيغة غير صالحة'),
    });
    const point = input ? parseCoordinates(input) : undefined;
    if (!point) return;
    const config = vscode.workspace.getConfiguration('azkar');
    await config.update('location.latitude', point.latitude, CONFIG_TARGET);
    await config.update('location.longitude', point.longitude, CONFIG_TARGET);
    await config.update('location.mode', 'manual', CONFIG_TARGET);
  });

  register('azkar.chooseAdhan', async () => {
    const picked = await vscode.window.showOpenDialog({
      canSelectMany: false,
      title: 'اختر ملف صوت الأذان',
      filters: { 'ملفات صوتية': ['mp3', 'wav', 'ogg', 'm4a'] },
    });
    const file = picked?.[0];
    if (!file) return;
    await vscode.workspace.getConfiguration('azkar').update('adhan.soundFile', file.fsPath, CONFIG_TARGET);
  });

  register('azkar.chooseHisnChapters', async () => {
    try {
      const chapters = await content.listChapters();
      const current = new Set(
        vscode.workspace.getConfiguration('azkar').get<number[]>('content.hisnChapters', []),
      );
      const picks = await vscode.window.showQuickPick(
        chapters.map((c) => ({ label: c.title, id: c.id, picked: current.has(c.id) })),
        { canPickMany: true, title: 'أبواب حصن المسلم', placeHolder: 'اختر الأبواب التي تريدها' },
      );
      if (!picks) return;
      await vscode.workspace
        .getConfiguration('azkar')
        .update('content.hisnChapters', picks.map((p: { id: number }) => p.id), CONFIG_TARGET);
    } catch {
      void vscode.window.showErrorMessage('تعذّر تحميل قائمة الأبواب. تحقق من الاتصال بالإنترنت.');
    }
  });

  register('azkar.clearAudioCache', async () => {
    await audio.clearCache();
    void vscode.window.showInformationMessage('تم حذف الأصوات المخزّنة مؤقتاً.');
  });
}
