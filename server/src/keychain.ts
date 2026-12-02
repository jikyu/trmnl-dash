import { runProcess, type RunProcess } from './process.ts';

/** Admin keys live in the login keychain, one generic password item per API org source. */
export type Keychain = {
  get(account: string): Promise<string | undefined>;
  set(account: string, key: string): Promise<void>;
  delete(account: string): Promise<void>;
  has(account: string): Promise<boolean>;
};

const SECURITY = '/usr/bin/security';
const SERVICE = 'trmnl-dash';
const TIMEOUT_MS = 15_000;
/** `security` exits with this code when no item matches. */
const NOT_FOUND = 44;

/**
 * Admin keys from Anthropic and OpenAI are letters, digits, '-' and '_'. Anything else is refused, which
 * also keeps the key from breaking the command line sent to `security -i`.
 */
export const isValidKey = (key: string) => /^[A-Za-z0-9_-]+$/.test(key);

const ACCOUNT = /^[a-z0-9:-]+$/;

function checkAccount(account: string): void {
  if (!ACCOUNT.test(account)) throw new Error(`Not a source id: ${account}`);
}

/**
 * Reads and writes items through the `security` tool that ships with macOS. Items it creates trust it,
 * so reads do not prompt. Writes go through `security -i` on stdin, so a key never appears in a
 * process argument list.
 */
export function securityKeychain({ run = runProcess }: { run?: RunProcess } = {}): Keychain {
  const find = (account: string, withPassword: boolean) => {
    checkAccount(account);
    return run(SECURITY, ['find-generic-password', '-s', SERVICE, '-a', account, ...(withPassword ? ['-w'] : [])], { timeoutMs: TIMEOUT_MS });
  };
  return {
    async get(account) {
      const { code, stdout } = await find(account, true);
      if (code === NOT_FOUND) return undefined;
      if (code !== 0) throw new Error(`security exited with code ${code}`);
      return stdout.trim();
    },
    async has(account) {
      const { code } = await find(account, false);
      if (code !== 0 && code !== NOT_FOUND) throw new Error(`security exited with code ${code}`);
      return code === 0;
    },
    async set(account, key) {
      checkAccount(account);
      if (!isValidKey(key)) throw new Error('An Admin key holds only letters, digits, "-" and "_".');
      const input = `add-generic-password -U -s ${SERVICE} -a ${account} -w ${key}\n`;
      const { code } = await run(SECURITY, ['-i'], { timeoutMs: TIMEOUT_MS, input });
      if (code !== 0) throw new Error(`security exited with code ${code}`);
    },
    async delete(account) {
      checkAccount(account);
      const { code } = await run(SECURITY, ['delete-generic-password', '-s', SERVICE, '-a', account], { timeoutMs: TIMEOUT_MS });
      if (code !== 0 && code !== NOT_FOUND) throw new Error(`security exited with code ${code}`);
    },
  };
}
