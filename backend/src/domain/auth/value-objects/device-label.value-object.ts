import { InvalidDeviceLabelError } from '../errors/invalid-device-label.error';

/** The longest label an owner may give a device, after trimming (plan 17, D-03). */
export const DEVICE_LABEL_MAX_LENGTH = 60;

/**
 * Any character of the Unicode "control" category — `\u0000`–`\u001f` and `\u007f`–`\u009f`.
 *
 * A label is shown in a list the owner reads to recognise a phone; a newline, a tab or an escape in
 * it is how a row starts to look like two, or like another one.
 */
const CONTROL_CHARACTER = /\p{Cc}/u;

/**
 * The name the **owner** gives a device, apart from the name the app reports (plan 17, D-03).
 *
 * Trimmed, between one and {@link DEVICE_LABEL_MAX_LENGTH} characters, with no control character.
 * Length is counted in code points, so a label in a script outside the Basic Multilingual Plane is
 * not cut shorter than one in Latin letters.
 */
export class DeviceLabel {
  private constructor(readonly value: string) {}

  /** @throws {InvalidDeviceLabelError} naming the one rule `raw` broke */
  static create(raw: string): DeviceLabel {
    const value = raw.trim();

    if (value.length === 0) {
      throw new InvalidDeviceLabelError('empty');
    }
    if ([...value].length > DEVICE_LABEL_MAX_LENGTH) {
      throw new InvalidDeviceLabelError('tooLong');
    }
    if (CONTROL_CHARACTER.test(value)) {
      throw new InvalidDeviceLabelError('controlCharacter');
    }

    return new DeviceLabel(value);
  }
}
