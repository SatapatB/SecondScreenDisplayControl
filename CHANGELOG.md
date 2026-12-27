# Changelog — LED Screen Studio

บันทึกการเปลี่ยนแปลงและฟีเจอร์ในแต่ละเวอร์ชันของ **LED Screen Studio (`SecondScreenDisplayControl`)**

---

## [1.0.16] - 2026-12-27

### Added
- **ฝัง MediaMTX (`v1.23.0`) รองรับภาพสดจากโดรน DJI Mavic 2 Pro และกล้องมือถือผ่าน RTMP / SRT → WebRTC (WHEP)**:
  - เพิ่มประเภท Source ใหม่ **`Drone / มือถือ (RTMP)`** พร้อม Preset สำหรับ **DJI Mavic / GO 4 / Fly** และ **กล้องมือถือ (Larix Broadcaster / PRISM Live Studio)** รองรับการตั้งชื่อ Stream Path แยกหลายกล้องพร้อมกัน (เช่น `/dji`, `/phone1`)
  - ระบบรับภาพผ่าน **WebRTC (WHEP)** ดีเลย์ต่ำ (~0.3–0.8 วินาที) ไม่ต้องแปลงภาพซ้ำด้วย FFmpeg รองรับเสียงและต่อใหม่อัตโนมัติเมื่อสัญญาณหลุด
  - ตรวจจับ IP ของเครื่องให้อัตโนมัติทุกเครือข่าย (**Wi-Fi / LAN / Hotspot** และ **Tailscale** สำหรับส่งภาพระยะไกลผ่าน 4G/5G) พร้อมปุ่มคัดลอกลิงก์ RTMP/SRT และ **QR Code** ทั้งในหน้าเพิ่ม Source และแผง Inspector
  - แพ็กไฟล์ `mediamtx.exe` มากับตัวติดตั้ง Windows `.exe` อัตโนมัติผ่าน `scripts/fetch-mediamtx.mjs` และ GitHub Actions

### Fixed
- **แก้ปัญหากล้อง UVC / Wireless HDMI (เช่น Canon R8) เฟรมเรตตกเหลือ ~5 FPS เมื่อเปิดพร้อมการ์ด Analog AV / DirectShow**:
  - ปิด `MediaFoundationVideoCapture` ใน Chromium (`electron/main.ts`) โดยไม่กระทบการจับภาพหน้าต่าง WGC และเพิ่ม `frameRate: { ideal: 30 }` ใน `src/hooks/useMediaStream.ts` เพื่อให้เปิดกล้องทั้งสองพร้อมกันได้ที่ **30 FPS เต็ม**

---

## [1.0.15] - 2026-12-14

### Fixed
- **ตั้งค่าฮาร์ดแวร์ DirectShow Crossbar และ PAL/NTSC Decoder โดยตรงผ่าน Windows COM (`electron/dshowComHelper.ts`)**:
  - คอมไพล์และรันตัวช่วยขนาดเล็กผ่าน .NET `csc.exe` เพื่อกำหนดขาอินพุต `IAMCrossbar` (ค้นหาขา Composite และ Audio ที่สัมพันธ์กันอัตโนมัติ หรือตาม Pin ที่เลือก) และตั้งค่าระบบภาพ `IAMAnalogVideoDecoder` (ตรวจจับ PAL/NTSC อัตโนมัติจากสัญญาณ Sync หรือบังคับ PAL/NTSC) ก่อนเปิด FFmpeg ช่วยแก้ปัญหาการ์ด Analog AV / AVerMedia ที่ไม่รับค่า Flag จาก FFmpeg
- **เพิ่มความเสถียรการเปิด-ปิดและกู้คืนสตรีม DirectShow (`electron/dshowManager.ts`)**:
  - ปิดโปรเซส FFmpeg อย่างเป็นลำดับ (`q` + รอปิดสมบูรณ์ด้วย `stoppingPromise` และตัวนับ `generation` เพื่อป้องกันการ์ด USB ค้าง/ล็อก), เพิ่มตัวจับเวลาเฟรมแรก (`5s`) พร้อมรีสตาร์ทอัตโนมัติสูงสุด 5 ครั้งหากการ์ดยังไม่ส่งภาพ, และจัดการโปรเซสหน้าต่างตั้งค่าไดรเวอร์ (`activeDialogProc`, timeout 45 วินาที) ไม่ให้ค้างซ้อนกัน
- **ปรับปรุงค่าเริ่มต้นและการเชื่อมต่อสตรีมหลายจอ (`src/components/control/AddEditSourceModal.tsx`, `src/components/SourceRenderer.tsx`)**:
  - เปลี่ยนค่าเริ่มต้น Crossbar Pin เป็นอัตโนมัติ (`-1`), เพิ่มพารามิเตอร์ `slot` แยกแต่ละจอพรีวิว/จอ LED เพื่อป้องกันเบราว์เซอร์รวมการเชื่อมต่อ MJPEG ซ้อนกัน และซ่อนข้อความ error ชั่วคราวระหว่างกำลังเชื่อมต่อ (`starting`)

---

## [1.0.14] - 2026-12-14

### Fixed
- **แก้ไขการตรวจจับการ์ด `AVerMedia USB Polaris Analog Capture` (และอุปกรณ์ DirectShow ที่รายงานเป็น `(none)` / `(video, audio)`)**:
  - แก้ตัวอ่านรายการอุปกรณ์ DirectShow ใน FFmpeg ให้รองรับการ์ดจับภาพ WDM / Hybrid ที่รายงานชนิดเป็น `(none)` หรือ `(video, audio)` แทนที่จะเห็นเฉพาะ `(video)` (และคัดแยกอุปกรณ์ที่เป็นเสียงล้วนออกอัตโนมัติ) พร้อมจัดเรียงให้การ์ด Capture แสดงอยู่ลำดับแรก
  - ผสานรายชื่ออุปกรณ์จากระบบกล้องของ Chromium เข้ากับรายการ DirectShow (พร้อมตัดรหัส USB VID:PID เช่น `(07ca:1831)` ออกให้อัตโนมัติ) ทำให้เลือก `AVerMedia USB Polaris Analog Capture` ได้จาก Dropdown ทันที
  - เพิ่มความเสถียรของ MJPEG DirectShow (`-rtbufsize 128M`, `-pix_fmt yuvj420p`) และเพิ่มระบบสำรองอัตโนมัติหากการ์ดไม่รองรับ Flag เลือก Pin ของ FFmpeg รวมถึงแสดงข้อความ error จริงจากไดรเวอร์ DirectShow
- **เพิ่มปุ่มสลับโหมดใน 1 คลิก** ในแท็บ `Camera / HDMI Card`: เมื่อผู้ใช้เลือกการ์ด Analog AV / AVerMedia ให้แสดงแถบแนะนำและปุ่ม **"สลับไปใช้ Analog AV / DirectShow"** ที่ย้ายชื่อการ์ดมาให้ทันที (และปรับข้อความแจ้งเตือน `NotReadableError` ให้แนะนำโหมด DirectShow)

---

## [1.0.13] - 2026-12-14

### Fixed
- **แก้ปัญหากดเต็มจอในหน้าต่างควบคุมเว็บ (YouTube / วิดีโอบนเว็บ) แล้วขยายเต็มจอ Monitor 1 ทับหน้าควบคุม**:
  - ตั้งค่าให้หน้าต่าง Browser Source ใช้การขยายเต็มจอแบบ HTML5 ภายในกรอบ Viewport ของหน้าต่างเท่านั้น (`fullscreenable: false` + ป้องกัน OS Fullscreen) ทำให้วิดีโอขยายเต็ม `100%` ของ Source และแสดงเต็มจอ LED โดยที่หน้าต่าง Interact ยังเป็นหน้าต่างปกติ ย่อ/ปิดลงได้โดยภาพยังเต็มกรอบ Source ต่อเนื่อง และกด `Esc` เพื่อออกได้ตามปกติ
- **คงสัดส่วนหน้าต่างควบคุมเว็บเป็น `16:9` และจำตำแหน่ง/ขนาดหน้าต่าง** เมื่อเปิดซ้ำขณะกำลังออนแอร์ เพื่อไม่ให้ขนาดภาพที่จับขึ้นจอ LED กระตุกหรือเปลี่ยนสัดส่วน

---

## [1.0.12] - 2026-12-14

### Fixed
- **ปรับหน้าต่าง เพิ่ม/แก้ไข Source (`AddEditSourceModal`), หน้าต่างรีโมท (`RemoteControlModal`) และหน้ารีโมทมือถือ (`RemoteView`)** ให้ใช้ชุดสี Neutral Charcoal + Acid-Lime (`#b8f344`) และรองรับ **Dark / Light Mode** ครบทุกหน้าต่าง ไม่มีปุ่มหรือกรอบสีฟ้า/เขียวเก่าหลงเหลือ

---

## [1.0.11] - 2026-12-14

### Improved
- **ปรับโทนสี Neutral Charcoal + Acid-Lime ทั้งระบบ (Dark & Light Mode)**:
  - เอาสีอมเขียวออกจากพื้นหลังและการ์ดทั้งหมดใน **Dark Mode** ให้เป็นโทนดำเทา Neutral Charcoal (`#090a0b` / `#131417`) ตัดกับปุ่มและตัวบ่งชี้สี **Acid-Lime (`#b8f344`) ตัวอักษรดำ (`#10120c`)**
  - ปรับ **Light Mode** (`#f3f3f1` / `#ffffff`) ให้ใช้ปุ่มและ Accent ชุดสี Acid-Lime เดียวกัน
  - รวมสีปุ่ม **`TAKE → Space`**, ป้าย & กรอบ **`PREVIEW`**, การ์ด & ป้าย **`PVW`**, และจุดสถานะ `Studio / รีโมท / จอ LED` ให้เข้าชุดสีเดียวกันทั้งระบบ
- **เปลี่ยนฟอนต์เป็น `IBM Plex Sans Thai`** — ฝังฟอนต์ `@fontsource/ibm-plex-sans-thai` (`400`, `500`, `600`, `700`) ลงในตัวโปรแกรม (ใช้งานออฟไลน์ได้ 100%) เพื่อความคมชัดของตัวอักษรไทยและตัวเลข broadcast

---

## [1.0.10] - 2026-12-14

### Improved
- **จัดวาง Layout Control Desk ใหม่ทั้งหมด**:
  - **คอลัมน์ขวาเต็มความสูงสำหรับ Source & Playlist**: ย้ายแผง Playlist มาไว้ใต้แถบ `จอ LED` ด้านขวาเต็มความสูงจนถึงด้านล่าง ดูรายการและภาพปก Playlist ได้ยาวและชัดเจนขึ้น
  - **คอลัมน์กลางคั่นระหว่าง `Input Sources` กับ `Playlist`**: รวมตัวจับเวลา `Timer` + แถบปรับเสียงหลักทรง Mixer + แผง `Overlays` (`Timer มุมจอ` / `นาฬิกา` / `โลโก้` / `ตัววิ่ง`) และ `ตั้งค่า Timer` ไว้คอลัมน์กลางเพื่อแยกสัดส่วนการใช้งานไม่ให้สับสน
  - **Slider ปรับขนาดจอตัวอย่าง (`Preview / Program`)**: เปลี่ยนปุ่ม `S / M / L` เป็น `- [Slider] +` ปรับขนาดได้ละเอียดต่อเนื่อง พร้อมแก้ให้กรอบ `Preview` และ `Program` กว้างสมดุลเท่ากันเสมอ
- **เพิ่มโหมดสี Light / Dark Mode**:
  - **Dark Mode**: โทน Deep Emerald-Charcoal (`#070a09` / `#0f1513` / Emerald `#14b885`)
  - **Light Mode**: โทน Warm Alabaster Paper & Ink-Charcoal (`#f2f3f0` / `#ffffff` / Ink `#181b19` / Blue `#2b7de9`) สลับได้ทันทีจากปุ่มมุมขวาบนและจดจำค่าอัตโนมัติ

---

## [1.0.9] - 2026-12-14

### Added
- **แหล่งสัญญาณใหม่ `Analog AV / DirectShow` (รองรับ AVerMedia Volar T2 และการ์ด AV สายเหลืองโดยตรง)** — ไม่ต้องเปิด OBS ซ้อนอีกต่อไป:
  - ฝัง **FFmpeg (`ffmpeg-static`)** ไว้ในตัวโปรแกรม (`asarUnpack`) พร้อมดึงรายชื่ออุปกรณ์ DirectShow ใน Windows อัตโนมัติ
  - เลือกขาอินพุต **Crossbar Input Pin** ได้ทันทีในหน้าเพิ่ม/แก้ไข Source และแผง Inspector: **`Composite สายเหลือง (Pin 1)`**, `S-Video (Pin 2)`, `Tuner (Pin 0)`, `Pin 3` หรือ `อัตโนมัติ`
  - มีปุ่มเปิดหน้าต่างตั้งค่าไดรเวอร์การ์ดของ Windows โดยตรง (**ตั้งค่า Crossbar** และ **ตั้งค่า PAL / NTSC**) พร้อมตัวเลือกบังคับระบบภาพ `Auto / PAL 576i / NTSC 480i` และลดเส้นลายภาพ (`Deinterlace yadif`)
  - ใช้สถาปัตยกรรมดึงสัญญาณ **1 กระบวนการต่อการ์ด** แล้วแจกภาพผ่าน localhost MJPEG ไปทั้งจอควบคุม (`Multiview / Program`) และจอ `LED Output` พร้อมกัน แก้ปัญหาการ์ด TV Tuner ล็อกเปิด 2 จอไม่ได้

---

## [1.0.8] - 2026-12-12

### Improved
- **ปลดล็อกข้อจำกัดการใส่ Video Source เกิน ~10 ช่อง** — เปลี่ยนการ์ดพรีวิวใน `Input Sources` สำหรับวิดีโอให้แสดงภาพปกเฟรมแรกแบบคิวจำกัด decoder แทนการเปิด `<video>` เล่นพร้อมกันทุกการ์ด ลดภาระเครื่องและป้องกัน Chromium/GPU decoder เต็ม ทำให้เพิ่ม Source ได้ไม่จำกัดและลื่นไหลขึ้น
- **แสดงเลขลำดับ Source ครบทุกช่อง (`1, 2, ..., 10, 11+`)** ใน `Input Sources` และปรับลดขนาดการ์ดต่ำสุดลงเหลือ `120px`
- **ปรับโฉม Playlist ใหม่ให้ดูง่ายชัดเจน**:
  - แสดงภาพปกพรีวิว (`Thumbnail`) ทั้งไฟล์รูปภาพและวิดีโอในทุกรายการทั้งในแผงด้านขวา (`Inspector`) และหน้าต่างเพิ่ม/แก้ไข Source
  - สลับมุมมองได้ทั้งแบบ **รายการ (List)** และ **ตารางรูปภาพ (Grid)** พร้อมแสดงป้าย `กำลังเล่น` ชัดเจน
  - เพิ่มปุ่ม **+ เพิ่มไฟล์**, ลากวางไฟล์ลงใน Playlist ได้โดยตรง, และปุ่ม **เลื่อนขึ้น / เลื่อนลง / ลบรายการ** โดยไม่ต้องเปิดหน้าต่างแก้ไข
  - ปรับรายการ Playlist บน **Web Remote (มือถือ)** ให้เป็นรายการแนวตั้งพร้อมเลขลำดับและสถานะอ่านง่าย

---

## [1.0.7] - 2026-12-12

### Fixed
- **แก้ปัญหา Window / Screen Capture กระพริบเหมือนรีเฟรชตลอดเวลา** — เปิดใช้ **Windows Graphics Capture (WGC)** กลับมา และปรับเฟรมเรตการจับหน้าต่างเป็น `30fps` เพื่อให้จับภาพโปรแกรมที่เร่งความเร็วด้วย GPU (เช่น OBS, AVerTV, PotPlayer, Windows Camera, Chrome) ได้ลื่นไม่กระพริบทั้งบนหน้าควบคุมและจอ LED
- **ปรับปรุงระบบ Camera / Capture Card และป้องกันการเปิดกล้องโน้ตบุ๊กเอง** — ไม่ให้ fallback ไปเปิดกล้องโน้ตบุ๊กโดยอัตโนมัติเมื่อยังไม่ได้เลือกอุปกรณ์, เพิ่มโหมด fallback ไม่บังคับความละเอียด `1080p` เพื่อรองรับการ์ดจับภาพรุ่น SD/Analog (`720×576`/`720×480`), เชื่อมต่อใหม่ตามชื่ออุปกรณ์อัตโนมัติเมื่อย้ายพอร์ต USB และแสดงข้อความสาเหตุ error จริงบนการ์ดพรีวิว

---

## [1.0.6] - 2026-12-12

### Added
- **ระบบ Web Remote ควบคุมผ่านมือถือ** — ไม่ต้องลงแอปเพิ่ม ใช้งานผ่านเบราว์เซอร์ (Safari / Chrome) บนมือถือที่ต่อ Wi-Fi หรือ Hotspot เดียวกัน
  - ฝัง **HTTP + Server-Sent Events (SSE) Server** ในตัวแอป พร้อมสร้าง **QR Code** แบบออฟไลน์และเลือก Network Adapter (Wi-Fi / Hotspot / LAN) ได้
  - ระบบป้องกันด้วย **รหัส PIN 4 หลัก** พร้อมปุ่มสุ่ม PIN ใหม่, สวิตช์เปิด/ปิดการบังคับใช้ PIN และแสดงจำนวนมือถือที่เชื่อมต่ออยู่
  - **ภาพพรีวิวจอ LED สดบนมือถือ (Live Program Preview)** พร้อมสวิตช์เปิด/ปิดการดึงภาพ
  - หน้าจอควบคุมสำหรับมือถือ 4 แท็บกดง่าย: **Sources** (+ แถบคุม Media/Playlist), **Timer** (Countdown / Count-Up), **Overlays** (เปิด/ปิด โลโก้ นาฬิกา Timer PiP และแก้ป้ายตัววิ่งสด), **เสียง/จอ** + ปุ่มฉุกเฉิน `Blackout`, `Freeze`, `Cut/Fade`, `TAKE`, `เปิด/ปิดจอ LED`

---

## [1.0.5] - 2026-12-11

### Added
- **ปรับขนาดจอแสดงผล Input Sources** — เพิ่มปุ่ม `-` / Slider / `+` ปรับความกว้างการ์ดใน Multiview Grid (`150px–360px`) และจดจำค่าอัตโนมัติ
- **ปรับขนาดจอแสดงผลหลัก (Stage Monitor)** — เพิ่มตัวเลือก `S / M / L` สำหรับจอ Program / Preview บนหน้าควบคุมหลัก

---

## [1.0.4] - 2026-12-11

### Added
- **โหมดจับเวลานับขึ้น (`Count-Up 00:00`)** — เริ่มนับจาก `00:00` ขึ้นไป พร้อมตั้งค่านาที/วินาทีเป้าหมายให้เปลี่ยนตัวเลขเป็น **สีแดง** และเลือกเปิด/ปิดการกะพริบเมื่อเกินกำหนดได้

### Fixed
- **CI/CD GitHub Actions Windows Release** — ปรับ Workflow การ build `.exe` บน `windows-latest` (`--publish never` ร่วมกับ `gh release upload`) ให้อัปโหลดทั้ง Portable `.exe` และ Setup `.exe` เข้า GitHub Releases อัตโนมัติสมบูรณ์

---

## [1.0.3] - 2026-12-11

### Fixed
- **ระบบวนซ้ำ Media / Playlist (`Loop 3 โหมด`)** — แก้ปัญหาไฟล์ใน Playlist เล่นข้ามไปไฟล์ถัดไปแม้กดเปิด Loop โดยแยกเป็น 3 โหมดชัดเจน:
  - `วนคลิปนี้` (`one`) — วนซ้ำเฉพาะไฟล์ที่กำลังเล่น ไม่ข้ามไปไฟล์ถัดไป
  - `วนทั้ง Playlist` (`all`) — เล่นต่อไฟล์ถัดไปอัตโนมัติและวนกลับไฟล์แรก
  - `ไม่วน` (`off`) — เล่นจบไฟล์แล้วหยุด
- **เปิดซอร์สโค้ดสาธารณะบน GitHub (`SecondScreenDisplayControl`)** พร้อมไฟล์ติดตั้ง Windows `.exe` บน GitHub Releases

---

## [1.0.2] - 2026-12-11

### Changed
- **ย่อส่วนสถานะจอ LED ออนแอร์ และปุ่มเปิด/ปิดจอ LED** ให้เป็นแถบแนวนอนกะทัดรัด ลดการกินพื้นที่หน้าจอควบคุม
- **ปุ่ม Loop บนการ์ด Media Source** — กดเปิด/ปิด Loop ได้โดยตรงจากการ์ด Input Sources และหน้า Inspector โดยไม่ต้องเข้าไปแก้ในหน้าต่างตั้งค่า

---

## [1.0.1] - 2026-12-11

### Added
- **ปรับขนาด Timer Overlay มุมจอ (PiP)** — เพิ่มปุ่ม `- / +` และ Slider ปรับขนาดได้ตั้งแต่ `50%–300%`
- **Drag & Drop ไฟล์สื่อ** — ลากไฟล์วิดีโอหรือรูปภาพมาวางในพื้นที่ Input Sources เพื่อสร้าง Source ใหม่ หรือวางทับบนการ์ด Media เดิมเพื่อเพิ่มเข้า Playlist ทันที
- **Logo แบบไฟล์วิดีโอ** — รองรับไฟล์วิดีโอหมุนวน (`WebM Alpha`, `MP4`, `MOV`) เป็นโลโก้มุมจอ พร้อมตัวเลือก **Screen Blend** สำหรับตัดพื้นหลังสีดำออก

---

## [1.0.0] - 2026-12-11

### Added
- **Dual-Display HDMI Extend Fullscreen**: เปิดจอ LED บนจอที่ 2 แบบไร้ขอบไม่มีขอบขาว ซ่อนเคอร์เซอร์เมาส์อัตโนมัติ พร้อมปรับสัดส่วน `Fit` / `Cover` / `Stretch`
- **5 แหล่งสัญญาณ (Input Sources)**: Media/Playlist, Camera/Capture Card, Window/Screen Capture (พร้อมแก้ปัญหา WGC capture), Single-Instance Interactive Browser (แก้ปัญหา YouTube/Web รีเฟรชและไม่ซิงก์), และ Countdown Timer เต็มจอ
- **หน้าจอควบคุม Obsidian Dark Bento UI**: Multiview Grid, Direct Switch & Studio Mode (`Preview → TAKE`), `Cut` / `Fade`, `Blackout [B]`, `Freeze [F]`
- **DSK Overlays**: ข้อความวิ่ง (Ticker), นาฬิกา, โลโก้มุมจอ และ Timer PiP
- **Audio Follows Video (AFV) & Auto-Save**: เสียงออกเฉพาะจอออนแอร์ บันทึกการตั้งค่าอัตโนมัติ และแพ็กเกจ Windows Portable / Setup `.exe`
