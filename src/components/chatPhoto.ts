// 상담봇에 올릴 사진을 방문자 기기 안에서 준비합니다: 크기 줄이기, 가리기, JPEG로 바꾸기.
// 새로 그린 그림만 보내므로 촬영 위치 같은 사진 속 숨은 정보는 함께 가지 않습니다.

// Claude가 한 장에서 읽는 최대 크기(긴 변 2,576px, 28px 칸 4,784개)에 맞춥니다. 더 크게 보내도 줄여서 읽습니다.
const MAX_EDGE = 2576;
const MAX_PIXELS = 4600 * 28 * 28; // 칸 수는 올림으로 세므로 조금 남겨 둡니다
const TARGET_BYTES = 900_000;

type Box = { x: number; y: number; w: number; h: number };

export class PhotoEditor {
  readonly canvas = document.createElement('canvas');
  private boxes: Box[] = [];
  private draft: Box | null = null;
  private constructor(private img: HTMLImageElement) {
    const { naturalWidth: w, naturalHeight: h } = img;
    const scale = Math.min(1, MAX_EDGE / Math.max(w, h), Math.sqrt(MAX_PIXELS / (w * h)));
    this.canvas.width = Math.round(w * scale);
    this.canvas.height = Math.round(h * scale);
    this.draw();
    this.listen();
  }

  /** 기기가 열 수 없는 형식이면 오류가 납니다. */
  static async open(file: File): Promise<PhotoEditor> {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return new PhotoEditor(img);
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  private draw() {
    const g = this.canvas.getContext('2d')!;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, this.canvas.width, this.canvas.height);
    g.drawImage(this.img, 0, 0, this.canvas.width, this.canvas.height);
    g.fillStyle = '#111';
    for (const b of this.draft ? [...this.boxes, this.draft] : this.boxes) g.fillRect(b.x, b.y, b.w, b.h);
  }

  // 가리기가 켜져 있을 때만 손가락으로 끈 네모를 검게 칠합니다. 꺼져 있으면 화면이 평소처럼 밀립니다.
  masking = false;
  onChange = () => {};
  private listen() {
    let from: { x: number; y: number } | null = null;
    const at = (e: PointerEvent) => {
      const r = this.canvas.getBoundingClientRect();
      return { x: ((e.clientX - r.left) / r.width) * this.canvas.width, y: ((e.clientY - r.top) / r.height) * this.canvas.height };
    };
    this.canvas.addEventListener('pointerdown', (e) => {
      if (!this.masking) return;
      e.preventDefault();
      this.canvas.setPointerCapture(e.pointerId);
      from = at(e);
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (!from) return;
      const to = at(e);
      this.draft = { x: Math.min(from.x, to.x), y: Math.min(from.y, to.y), w: Math.abs(to.x - from.x), h: Math.abs(to.y - from.y) };
      this.draw();
    });
    const end = () => {
      const min = this.canvas.width / 100; // 살짝 스친 것은 빼고 칠합니다
      if (this.draft && this.draft.w > min && this.draft.h > min / 2) this.boxes.push(this.draft);
      from = null;
      this.draft = null;
      this.draw();
      this.onChange();
    };
    this.canvas.addEventListener('pointerup', end);
    this.canvas.addEventListener('pointercancel', end);
  }

  get masked() { return this.boxes.length; }
  undo() { this.boxes.pop(); this.draw(); this.onChange(); }

  async toJpeg(): Promise<Blob> {
    let blob: Blob | null = null;
    for (const q of [0.85, 0.72, 0.6, 0.45]) {
      blob = await new Promise<Blob | null>((ok) => this.canvas.toBlob(ok, 'image/jpeg', q));
      if (blob && blob.size <= TARGET_BYTES) break;
    }
    if (!blob) throw new Error('jpeg');
    return blob;
  }
}
