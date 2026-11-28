import * as vscode from 'vscode';
import { detectLocation, type GeoResult } from '../core/geo';

const KEY = 'azkar.location.v1';
const CONSENT_KEY = 'azkar.location.consent';

/** الموقع يُحدَّد بعد موافقة صريحة، مرة واحدة، ثم يُخزَّن محلياً. */
export class LocationService {
  constructor(private readonly state: vscode.Memento) {}

  cached(): GeoResult | undefined {
    return this.state.get<GeoResult>(KEY);
  }

  async detect(force = false): Promise<GeoResult | undefined> {
    const cached = this.cached();
    if (cached && !force) return cached;

    if (!this.state.get<boolean>(CONSENT_KEY)) {
      const choice = await vscode.window.showInformationMessage(
        'لحساب مواقيت الصلاة سنحدد موقعك التقريبي من عنوان IP عبر خدمة freeipapi.com مرة واحدة فقط، ويُخزَّن الناتج على جهازك. يمكنك بدلاً من ذلك إدخال الموقع يدوياً.',
        { modal: true },
        'موافق',
        'إدخال يدوي',
      );
      if (choice !== 'موافق') {
        if (choice === 'إدخال يدوي') await vscode.commands.executeCommand('azkar.setManualLocation');
        return undefined;
      }
      await this.state.update(CONSENT_KEY, true);
    }

    const result = await detectLocation();
    await this.state.update(KEY, result);
    return result;
  }

  async clear(): Promise<void> {
    await this.state.update(KEY, undefined);
  }
}
