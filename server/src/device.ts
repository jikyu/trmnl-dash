import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { join } from 'node:path';
import { readJson, writeJsonAtomic } from './config.ts';

/** What a device reports about itself when it asks for a key. */
export type DeviceInfo = { mac: string; model?: string; firmware?: string; width?: number; height?: number };

/** What a device reports on each check-in. */
export type CheckIn = { batteryVoltage?: number; rssi?: number; firmware?: string; model?: string };

type Registration = {
  mac: string;
  /** A secret: it leaves this store only in the one setup answer that hands it out. */
  apiKey: string;
  friendlyId: string;
  approvedAt: string;
  keyIssued: boolean;
};

export type PublicRegistration = Pick<Registration, 'mac' | 'friendlyId' | 'approvedAt'>;

export type DeviceView = {
  waiting?: DeviceInfo & { at: string };
  registered?: PublicRegistration;
  lastCheckIn?: CheckIn & { at: string };
};

const FRIENDLY_ID_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const normalizeMac = (mac: string) => mac.trim().toUpperCase();
const digest = (value: string) => createHash('sha256').update(value).digest();

/**
 * The one registered device and its key, kept in `device.json` (mode 0600), plus the device waiting for
 * approval and the last check-in, kept in memory.
 */
export class DeviceStore {
  private readonly file: string;
  private registration?: Registration;
  private waiting?: DeviceInfo & { at: string };
  private lastCheckIn?: CheckIn & { at: string };

  constructor(
    dataDir: string,
    private readonly now: () => Date,
  ) {
    this.file = join(dataDir, 'device.json');
    this.registration = readJson<Registration>(this.file);
  }

  /**
   * Answers a device asking for a key. A newly approved device gets its key once. Every other request,
   * including a later one from the registered device, waits for the person to approve it, so a client
   * that only knows the MAC address cannot fetch the key.
   */
  noteSetupRequest(info: DeviceInfo): Pick<Registration, 'apiKey' | 'friendlyId'> | undefined {
    const mac = normalizeMac(info.mac);
    const registration = this.registration;
    if (registration && registration.mac === mac && !registration.keyIssued) {
      this.save({ ...registration, keyIssued: true });
      return { apiKey: registration.apiKey, friendlyId: registration.friendlyId };
    }
    this.waiting = { ...info, mac, at: this.now().toISOString() };
    return undefined;
  }

  /** Registers the waiting device in place of any registered one. Fails unless `mac` is the waiting device. */
  approve(mac: string): PublicRegistration | undefined {
    if (!this.waiting || this.waiting.mac !== normalizeMac(mac)) return undefined;
    const friendlyId = Array.from({ length: 6 }, () => FRIENDLY_ID_CHARS[randomInt(FRIENDLY_ID_CHARS.length)]).join('');
    this.save({
      mac: this.waiting.mac,
      apiKey: randomBytes(24).toString('base64url'),
      friendlyId,
      approvedAt: this.now().toISOString(),
      keyIssued: false,
    });
    this.waiting = undefined;
    this.lastCheckIn = undefined;
    return this.publicView().registered;
  }

  /** True only for the registered device's MAC with its key. The keys are compared in constant time. */
  authorize(mac: string | undefined, token: string | undefined): boolean {
    const registration = this.registration;
    if (!registration || mac === undefined || token === undefined) return false;
    return normalizeMac(mac) === registration.mac && timingSafeEqual(digest(token), digest(registration.apiKey));
  }

  recordCheckIn(checkIn: CheckIn): void {
    this.lastCheckIn = { at: this.now().toISOString(), ...checkIn };
  }

  /** The only view of the store that leaves it for the dashboard. It never holds the key. */
  publicView(): DeviceView {
    const r = this.registration;
    return {
      waiting: this.waiting,
      registered: r && { mac: r.mac, friendlyId: r.friendlyId, approvedAt: r.approvedAt },
      lastCheckIn: this.lastCheckIn,
    };
  }

  private save(registration: Registration): void {
    writeJsonAtomic(this.file, registration, 0o600);
    this.registration = registration;
  }
}
