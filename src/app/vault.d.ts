// The password vault (src/vault/vault.js) runs before the app and exposes window.__ocVault.
interface OcVault {
  ready: Promise<void>;
  storage: Storage;
  touch(): void;
  openFile(text: string, o?: { secret?: string; requireEncrypted?: boolean }): Promise<string>;
  sealFile(text: string): Promise<string>;
  isPlainFile(text: string): boolean;
  sealLocal(text: string): Promise<string>;
  openLocal(text: string): Promise<string>;
  lock(msg?: string): void;
  flush(): Promise<unknown>;
  isUnlocked(): boolean;
  isPassword(p: string): boolean;
  wipe(p: string): Promise<void>;
}
interface Window {
  __ocVault: OcVault;
}
