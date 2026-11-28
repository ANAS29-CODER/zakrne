import * as vscode from 'vscode';
import { registerCommands } from './commands';
import { Controller } from './controller';
import { AudioService } from './services/audioService';
import { ContentService } from './services/contentService';
import { LocationService } from './services/locationService';

export async function activate(context: vscode.ExtensionContext): Promise<void> {
  const storage = context.globalStorageUri.fsPath;
  const output = vscode.window.createOutputChannel('ذكرني');
  const audio = new AudioService(storage);
  const content = new ContentService(storage + '/content');
  const location = new LocationService(context.globalState);
  const controller = new Controller(location, content, audio, output);

  registerCommands(context, controller, audio, content);

  context.subscriptions.push(
    output,
    controller,
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration('azkar')) void controller.reload();
    }),
  );

  await controller.start();
}

export function deactivate(): void {
  // كل شيء يُنظَّف عبر context.subscriptions.
}
