// The password vault (src/legacy/vault.js) runs before the app and exposes window.__ocVault.
interface OcVault {
  ready: Promise<void>;
  storage: Storage;
  touch(): void;
  openFile(text: string): Promise<string>;
}
interface Window {
  __ocVault: OcVault;
}
