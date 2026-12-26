// 상담봇에 올린 사진(급여명세서·근로계약서)을 다루는 모듈입니다.
// 사진은 메모리에서 Anthropic으로 넘기기만 하고 어디에도 저장하거나 기록하지 않습니다.
// 무료 요금제의 요청당 CPU 시간(10ms)을 넘지 않도록, 큰 base64 글자를 JSON으로 풀거나 다시 묶지 않습니다.
//   방문자 화면 → (multipart, 사진 원본 바이트) → 여기 → 바이트를 바로 base64 바이트로 바꿔 요청 본문에 끼워 넣기

// nodejs_compat의 전역 Buffer(기기 기본 기능이라 큰 사진도 빠르게 바꿉니다)
declare const Buffer: { from(data: ArrayBuffer, offset: number, length: number): { toString(encoding: "base64"): string } };

export const PHOTO_DAILY_MAX = 2; // 같은 접속 주소가 하루에 올릴 수 있는 사진 수(화면 문구와 함께 고칩니다)
const PHOTO_MAX_BYTES = 1_500_000; // 사진 한 장 상한. 화면에서 90만 바이트 안팎으로 줄여 보냅니다.
const BODY_MAX_BYTES = 4_000_000;

export const PHOTO_LIMIT_HINT =
  "사진은 하루 2장까지만 올릴 수 있습니다. 같은 와이파이처럼 접속 주소를 함께 쓰는 분이 올린 사진도 함께 셉니다. 글로 하는 질문은 계속하실 수 있고, 서류 검토가 급하시면 전화 051-832-7227로 연락해 주세요.";
const PHOTO_BAD_HINT = "이 사진은 읽을 수 없습니다. 사진을 다시 골라 주세요.";

// IPv6는 한 기기가 뒷자리를 바꿔 가며 쓰므로 앞 네 묶음(/64)까지만 봅니다.
function addressGroup(ip: string): string {
  if (!ip.includes(":")) return ip;
  const [head, tail] = ip.toLowerCase().split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const zeros = tail === undefined ? 0 : Math.max(0, 8 - left.length - right.length);
  return [...left, ...Array<string>(zeros).fill("0"), ...right]
    .slice(0, 4)
    .map((g) => g.replace(/^0+(?=.)/, ""))
    .join(":");
}

// 질문 횟수와 같은 방식: 한국 날짜 + 접속 주소를 SHA-256으로 바꾼 값만 키로 씁니다.
export async function photoKey(ip: string): Promise<string> {
  const day = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
  const text = `busansanjae-photo:${day}:${addressGroup(ip)}`;
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  const hex = [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `p:${day}:${hex.slice(0, 32)}`;
}

export function isPhotoRequest(request: Request): boolean {
  return (request.headers.get("Content-Type") ?? "").toLowerCase().startsWith("multipart/form-data");
}

/** 대화(JSON)와 사진을 꺼냅니다. 잘못된 요청이면 방문자에게 보여 줄 문구를 돌려줍니다. */
export async function readPhotoForm(request: Request): Promise<{ body: unknown; photos: Uint8Array[] } | string> {
  if (Number(request.headers.get("Content-Length") ?? 0) > BODY_MAX_BYTES) return "사진이 너무 큽니다. 사진을 다시 골라 주세요.";
  let form: FormData;
  let body: unknown;
  try {
    form = await request.formData();
    body = JSON.parse(String(form.get("body") ?? ""));
  } catch {
    return "잘못된 요청입니다.";
  }
  // 두 가지 동의는 화면에서도 확인하지만, 동의 없이 온 사진은 서버에서도 받지 않습니다.
  if (form.get("consentUse") !== "1" || form.get("consentAbroad") !== "1") {
    return "사진을 올리려면 개인정보 수집·이용과 국외 이전에 모두 동의해 주세요.";
  }
  const files = form.getAll("photo") as unknown[];
  if (files.length === 0) return "잘못된 요청입니다.";
  if (files.length > PHOTO_DAILY_MAX) return PHOTO_LIMIT_HINT;
  const photos: Uint8Array[] = [];
  for (const f of files) {
    if (!(f instanceof Blob)) return "잘못된 요청입니다.";
    if (f.size > PHOTO_MAX_BYTES) return "사진이 너무 큽니다. 사진을 다시 골라 주세요.";
    const bytes = new Uint8Array(await f.arrayBuffer());
    // 화면이 항상 JPEG로 바꿔 보내므로 JPEG만 받습니다.
    if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) return PHOTO_BAD_HINT;
    photos.push(bytes);
  }
  return { body, photos };
}

/**
 * SDK에는 사진 자리에 짧은 표시(marks)만 넣어 보내고, 실제로 보내기 직전에 그 자리를 base64로 바꿉니다.
 * 표시는 요청마다 새로 만든 무작위 값이라 방문자가 쓴 글과 겹치지 않습니다.
 */
export function photoFetch(photos: Uint8Array[], marks: string[]) {
  return (url: string | URL | Request, init?: RequestInit): Promise<Response> => {
    if (typeof init?.body !== "string") throw new Error("photo_body");
    const enc = new TextEncoder();
    const parts: Uint8Array[] = [];
    let rest = init.body;
    photos.forEach((photo, i) => {
      const at = rest.indexOf(marks[i]);
      if (at < 0) throw new Error("photo_mark");
      const base64 = Buffer.from(photo.buffer as ArrayBuffer, photo.byteOffset, photo.byteLength).toString("base64");
      parts.push(enc.encode(rest.slice(0, at)), enc.encode(base64));
      rest = rest.slice(at + marks[i].length);
    });
    parts.push(enc.encode(rest));
    const body = new Uint8Array(parts.reduce((n, p) => n + p.byteLength, 0));
    let offset = 0;
    for (const p of parts) { body.set(p, offset); offset += p.byteLength; }
    const headers = new Headers(init.headers);
    headers.delete("content-length");
    return fetch(url, { ...init, headers, body });
  };
}
