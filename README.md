# LED Screen Studio (`SecondScreenDisplayControl`)

โปรแกรมควบคุมการแสดงผลขึ้นจอ LED / จอที่ 2 แบบ Extend (HDMI) บน Windows พร้อมหน้าจอควบคุม Multiview บนจอที่ 1, สลับภาพหลายแหล่งสัญญาณสไตล์ OBS, ระบบ Overlay (DSK) และระบบนับถอยหลังในตัว

## ดาวน์โหลดไฟล์ติดตั้ง (.exe)
สามารถดาวน์โหลดไฟล์พร้อมใช้งานสำหรับ Windows (แบบ **Portable `.exe`** และ **Setup Installer `.exe`**) ได้ที่หน้า **[GitHub Releases](https://github.com/SatapatB/SecondScreenDisplayControl/releases)**

---

## ความสามารถหลัก
- **Dual-Display HDMI Extend Fullscreen**: ตรวจจับจออัตโนมัติ เปิดหน้าต่างแสดงผลบนจอที่ 2 แบบไร้ขอบเต็มจอ ไม่มีแถบ/ขอบขาว พร้อมซ่อนเคอร์เซอร์เมาส์ และเลือกสัดส่วนภาพได้ (`Fit` / `Cover` / `Stretch`)
- **รองรับ 5 แหล่งสัญญาณ (Input Sources)**:
  - **Media / Playlist**: วิดีโอ (`MP4`, `MOV`, `WebM`, `MKV`) และรูปภาพ (`PNG`, `JPG`, `GIF`, `WebP`) รองรับ **Drag & Drop** ลากวางไฟล์เพื่อสร้างหรือเพิ่มเข้า Playlist, เลือกโหมดวนซ้ำได้ 3 แบบ (`วนคลิปนี้` / `วนทั้ง Playlist` / `ไม่วน`)
  - **Camera / Capture Card**: รับภาพสดจากกล้องเว็บแคม หรือ HDMI Capture Card
  - **Window / Screen Capture**: จับภาพหน้าต่างโปรแกรมอื่น (เช่น PowerPoint, Chrome) หรือทั้งหน้าจอ
  - **Browser / Web URL**: ระบบ Single-Instance Browser ควบคุมหน้าเว็บ/YouTube ได้โดยตรงผ่านหน้าต่าง Interact โดยไม่รีเฟรชหรือหลุดซิงก์ระหว่างสลับ Source
  - **Countdown Timer**: นับถอยหลังเต็มจอ LED พร้อมปุ่ม Start/Pause/Reset, ปรับเวลาด่วน (`-1m`, `+1m`, `-10s`, `+10s`), Preset (`5 / 10 / 15 / 30` นาที) และเปลี่ยนสี/กะพริบอัตโนมัติเมื่อใกล้หมดเวลา
- **Control Desk & Switching**:
  - **Multiview Grid** แสดงภาพสดทุก Source พร้อมไฟสถานะ `LIVE` / `PVW`
  - **Direct Switch** (กดสลับขึ้นจอทันที) และ **Studio Mode** (`Preview → TAKE`)
  - เอฟเฟกต์ `Cut` / `Fade` และปุ่มฉุกเฉิน `Blackout [B]` / `Freeze [F]`
- **DSK Overlays (ซ้อนทับด้านบนตลอดเวลา)**:
  - ข้อความวิ่ง / ป้ายประกาศ (Ticker)
  - นาฬิกามุมจอ (Clock)
  - โลโก้มุมจอ (รองรับทั้งรูปภาพ **และไฟล์วิดีโอหมุนวน** พร้อมตัวเลือก Screen Blend ตัดพื้นหลังดำ)
  - Timer มุมจอ (ปรับขยาย-ลดขนาดได้ `50%–300%`)
- **Audio Follows Video (AFV)**: จอพรีวิวปิดเสียงอัตโนมัติ ส่งเสียงเฉพาะ Source ที่กำลังออนแอร์ + Master Volume/Mute + Mute แยก Source
- **Auto-Save & Hotkeys**: บันทึกการตั้งค่าอัตโนมัติ และคีย์ลัด `1–9` สลับ Source, `Space` TAKE, `B` Blackout, `F` Freeze

---

## การพัฒนาและสร้างไฟล์ .exe เอง

```powershell
# ติดตั้ง dependencies
npm install

# รันโหมดพัฒนา (Hot Reload)
npm run dev

# Build แล้วเปิดใช้งานทันที
npm start

# ตรวจสอบ TypeScript
npm run typecheck

# สร้างไฟล์ Windows .exe (Portable + Setup) ลงโฟลเดอร์ release/
npm run build:win
```

> ทุกครั้งที่มีการ Push โค้ดขึ้น Branch `main` ระบบ **GitHub Actions** (`.github/workflows/release-win.yml`) จะทำการตรวจสอบ `typecheck`, Build และอัปโหลดไฟล์ `.exe` ขึ้นหน้า **GitHub Releases** ให้อัตโนมัติตามเวอร์ชันใน `package.json`
