// Khai bao kieu cho kiem tra JS trinh duyet (tsconfig.web.json). Khong duoc nap vao trang.

// Cau noi do app Android (KioskBridge.kt) gan vao WebView
interface Window {
  KioskBridge?: { startLock(): void; stopLock(): void; unlock?(): void; isDeviceOwner?(): boolean; releaseDevice?(): void; appVersion?(): string; accessibilityServices?(): string; openDownload?(url: string): void; isPinned?(): boolean };
  katex?: { renderToString(tex: string, options?: object): string };
  webkitRequestFullscreen?: () => Promise<void>;
  // Trang thi sinh: dang nhap lai trong trang khi ve het han (exam.js), apiRequest goi
  requestStudentRelogin?: () => Promise<boolean>;
}

// Code goi .value / .disabled / .select() tren ket qua getElementById / querySelector.
// Tra `any` de tsc khong bao nhieu hang tram cho; loi that (sai ten ham, sai bien) van bi bat.
interface Document {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => void;
  getElementById(elementId: string): any;
  querySelector(selectors: string): any;
  querySelectorAll(selectors: string): any;
}

interface Element {
  querySelector(selectors: string): any;
  querySelectorAll(selectors: string): any;
  closest(selectors: string): any;
}

interface EventTarget {
  closest?(selectors: string): any;
  tagName?: string;
  value?: string;
  dataset?: DOMStringMap;
}

interface HTMLElement {
  webkitRequestFullscreen?: () => Promise<void>;
  // Trang thi sinh: dang nhap lai trong trang khi ve het han (exam.js), apiRequest goi
  requestStudentRelogin?: () => Promise<boolean>;
}

// Keyboard Lock API (Chrome/Edge), chua co trong lib dom
interface Navigator {
  keyboard?: { lock(keys?: string[]): Promise<void>; unlock(): void };
}

// app.js co nhanh `module.exports` cho Node
declare var module: { exports: unknown } | undefined;
