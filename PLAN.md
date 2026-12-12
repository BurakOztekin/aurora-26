# Aurora-26 · Eve Dönüş Görev Kontrolü — Uygulama Planı

> **Bu dosyayı uygulayacak model için (Opus 5.5 Medium):** Fazları sırayla uygula. Her fazın sonunda "Bitti sayılır" maddelerini ve komutları kontrol et. Bir şey bu planla çelişiyorsa planı izle; plan dışı özellik ekleme. Saat 5:30'da yeni özellik yazmayı bırak (bkz. §10).

---

## 1. Bağlam

GDG on Campus TEDU **Jingle Web Jam 2026** hackathonu (Ankara). Görev: Aurora-26 istasyonundaki arızaları yöneten, robotlara görev atanan, kaynakları hesaplayan ve dönüşe hazır olmayı veriye dayalı gösteren bir web uygulaması. Kodlama süresi **~6 saat**, jüri sunumu **5 dakika**.

Jüri puanları: Problem Çözümü %25 · UX/UI %25 · Özgünlük %15 · Teknik %15 · Noel+Uzay teması %10 · Sunum %10. Eşitlikte Problem Çözümü kazanır. Tek deneyimi çok iyi yapmak, her şeyi biraz yapmaktan iyidir.

Kaynak dosyalar (Masaüstü): `space_station.json` (veri seti), `VERI_SETI.md` (kurallar), `HACKATHON.md`, `Jingle-Web-Jam-2026-Katilimci-Rehberi.pdf`.

**Takımın verdiği kararlar:**
| Konu | Karar |
|---|---|
| Format | Vite + React + TypeScript görev kontrol paneli; Three.js yalnızca final "eve dönüş" sahnesinde |
| Süre | ~6 saat; kapsam buna göre kesildi (P0/P1/P2) |
| Deploy | Netlify (sürükle-bırak; `_headers` ile güvenlik başlıkları) |
| Güvenlik | SHA-256 (Web Crypto) bütünlük + CSP ve güvenlik başlıkları. PBKDF2 yok: parola yok, login yasak |
| Makine | MacBook (arm64). Homebrew ve git var, **Node.js yok** → Faz 0'da kurulacak. Windows gerekmez |
| Arayüz dili | Türkçe (`<html lang="tr">`) |

---

## 2. Senaryo çözümü (doğrulanmış sayılar)

Bütün olası komut sıraları Python ile tek tek denendi (brute force). Aşağıdaki sayılar hem NOVA önerileri hem de birim testleri için **altın değerlerdir**.

### 2.1 Gerçekler
- Her görevi yalnızca **tek bir robot** yapabilir: scan/calibrate/verify → SCOUT, power_fix/attitude_fix/comms_fix → SPARK, life_*/dock_fix → PATCH. Asıl kararlar: **sıralama**, **hızlı mı eko mu filtre**, **iletişim onarılsın mı**.
- Enerji, batarya ve süre hiçbir geçerli planda ayrılışı engellemiyor. **Tek gerçek tehlike oksijen**: yaşam destek geç onarılırsa O₂ 60'ın altına iner ve ayrılış kilitlenir (18 çıkmaz sokak sırası var, hepsinin nedeni oksijen).
- O₂ tüketimi = `toplam süre + yaşam destek onarımının bittiği dakika` (onarıma kadar 2/dk, sonra 1/dk). Yani yaşam desteği **power_fix'ten hemen sonra** yapmak her zaman en iyisi.
- power_fix diğer 7 görevin hepsini kilitliyor → **kök neden güç hattı**.

### 2.2 Önerilen optimal plan (190 dk)
| # | Görev | Robot | Bitiş dk | Enerji | O₂ | SPARK | PATCH | SCOUT |
|---|---|---|---:|---:|---:|---:|---:|---:|
| 0 | başlangıç | – | 0 | 220 | 460 | 60 | 60 | 50 |
| 1 | scan | SCOUT | 15 | 212 | 430 | 60 | 60 | 42 |
| 2 | power_fix | SPARK | 50 | 187 | 360 | 40 | 60 | 42 |
| 3 | life_fast | PATCH | 80 | 152 | 300 | 40 | 42 | 42 |
| 4 | attitude_fix | SPARK | 125 | 112 | 255 | 15 | 42 | 42 |
| 5 | calibrate | SCOUT | 150 | 94 | 230 | 15 | 42 | 27 |
| 6 | dock_fix | PATCH | 175 | 78 | 205 | 15 | 27 | 27 |
| 7 | verify | SCOUT | 190 | 70 | 190 | 15 | 27 | 17 |

Ayrılış 01:10 UTC → varış **03:10 UTC** (06:00 hedefinden 2 sa 50 dk önce).

### 2.3 Alternatifler (Resource Optimizer tablosu; her biri en iyi sıralamayla)
| Varyant | Süre | Ayrılış | Varış | Enerji | O₂ | Not |
|---|---:|---|---|---:|---:|---|
| Hızlı (önerilen) | 190 | 01:10 | 03:10 | 70 | 190 | |
| Hızlı + İletişim | 210 | 01:30 | 03:30 | 58 | 170 | SPARK bataryası 5'e iner |
| Eko | 215 | 01:35 | 03:35 | 87 | 140 | 17 enerji tasarrufu, 50 O₂ kaybı |
| Eko + İletişim | 235 | 01:55 | 03:55 | 75 | 120 | |

### 2.4 Tuzaklar ve "Dönüşsüz Nokta" (demonun en güçlü anı)
- **Eko-son tuzağı:** scan → power_fix → attitude_fix → calibrate → dock_fix → life_eco → verify ⇒ t=215, E=87, **O₂=45 < 60 → ayrılış engelli**.
- **Dönüşsüz nokta:** scan → power_fix → attitude_fix → calibrate → dock_fix sonrası (t=145, O₂=170) dönüş hâlâ mümkün, ama **yalnızca life_fast ile** (O₂ 95 kalır). life_eco seçilirse O₂ 45'e düşer. Bu noktada **comms_fix yapılırsa** (t=165, O₂=130) eve dönüş artık **imkânsız**.
- O₂ hiçbir sırada 0'ın altına inmiyor (en kötü toplam tüketim 455 < 460).

### 2.5 Geçersiz komut örnekleri (test edilecek; tüm nedenler birlikte döner)
| Durum | Komut | Beklenen ret kodları |
|---|---|---|
| başlangıç | spark/power_fix | `DEPENDENCY_MISSING(scan)` |
| başlangıç | spark/scan | `SKILL_MISMATCH` |
| scan+power_fix sonrası | patch/attitude_fix | `SKILL_MISMATCH` |
| scan+power_fix+life_fast sonrası | patch/life_eco | `EXCLUSIVE_CONFLICT(life_fast)`, `OUT_OF_STOCK(part_filter)` |
| scan+power_fix sonrası | scout/verify | `DEPENDENCY_MISSING(dock_fix)`, `MODULE_NOT_NOMINAL(life, attitude, dock)` |
| scan sonrası | scout/scan | `ALREADY_DONE` |

---

## 3. Ürün konsepti

**Ad:** "AURORA-26 · Eve Dönüş Görev Kontrolü". Kullanıcı Dünya'daki görev kontrol ekibi. NOVA önerir, **karar kullanıcıda**.

**Akılda kalacak üç fikir:**
1. **Hazırlık Ağacı:** Noel ağacının 10 ışığı ayrılışın 10 koşulunu gösterir (§6.4). Hepsi yanınca tepedeki yıldız yanar ve "AYRILIŞ ONAYI" butonu açılır. Ece'nin aile mesajı ("Ağacın ışıklarını benim için açık bırakın.") bu ağaca bağlanır.
2. **Dönüşsüz Nokta Radarı (NOVA):** Plana eklenen her adımdan sonra NOVA, eve dönüşün hâlâ mümkün olup olmadığını çözücüyle hesaplar. Mümkün değilse o adımı işaretler ve kurtaran tek seçeneği söyler.
3. **İletişim ikilemi:** comms_fix zorunlu değil. Maliyeti 20 dk, 12 enerji ve 20–40 O₂; karşılığında ailelerden canlı yanıtlar açılır. Böylece duygusal ama ölçülebilir bir karar ortaya çıkar.

**Ekran düzeni (1280×720 ve üstü, tek sayfa, login yok):**
```
┌ TopBar: Sim saati 22:00 UTC · Ayrılışa kalan (04:00'e) · Enerji · O₂ (+hız ×2/×1) · Mürettebat 4/4 · [Geri al] [Sıfırla] ┐
├ Sol (≈28%)               ├ Orta (≈44%)                         ├ Sağ (≈28%)              ┤
│ İstasyon modülleri       │ Görev Panosu (9 kart, bağımlılık     │ NOVA paneli             │
│ (6 kart, durum+sağlık+   │  derinliğine göre sütunlar)          │ (teşhis, öncelik,       │
│  sparkline)              │ Plan Kuyruğu (projeksiyon satırları) │  öneri tablosu, uyarı)  │
│ Alarmlar (öncelik sıralı)│ Kaynak Zaman Çizelgesi (O₂/Enerji)   │ Hazırlık Ağacı + liste  │
│ Robotlar · Parçalar      │                                      │ Mürettebat · [AYRILIŞ]  │
└──────────────────────────┴──────────────────────────────────────┴─────────────────────────┘
Footer: "Veri seti SHA-256: 3fbd2a78… ✓" · "Kurgusal simülasyon"
```
1100 px'in altında sütunlar alt alta dizilir.

---

## 4. Teknik mimari

- **Stack:** Vite + React 18/19 + TypeScript (strict) · Tailwind CSS v4 (`@tailwindcss/vite`) · Three.js (yalnızca lazy-load final sahnesi) · Vitest.
- **Ek kütüphane yok:** grafikler elle yazılmış SVG, durum yönetimi `useReducer` + Context. Harici font, CDN ve ağ isteği yok (CSP `'self'` kalsın diye). Font: sistem yığını + sayılar için `ui-monospace`.
- **Veri:** `src/data/space_station.json` Masaüstü'ndeki dosyanın **byte'ı byte'ına kopyası** (`cp`). `import raw from './space_station.json?raw'` ile alınır, `JSON.parse(raw)` ile kullanılır. Böylece hem bundle'a gömülür (fetch hatası olmaz) hem de SHA-256 ile doğrulanabilir.
- **Motor saf fonksiyonlar** (`src/engine/*`): React'e bağımlı değildir, girdiyi değiştirmez (`structuredClone`), aynı girdiye aynı çıktıyı verir. UI yalnızca motoru çağırır.

### Dosya yapısı (`~/Desktop/aurora-26/`)
```
index.html                      lang="tr", inline script YOK
public/_headers                 Netlify güvenlik başlıkları (§8)
public/favicon.svg
src/main.tsx, src/App.tsx, src/index.css (Tailwind + @theme renk token'ları)
src/data/space_station.json     (kopya, DEĞİŞTİRME)
src/data/scenario.ts            raw import, parse, tipli export, EXPECTED_DATA_SHA256
src/data/labels.ts              TR etiketler: yetenek, durum, modül ikonları, ret mesaj şablonları
src/data/story.ts               aile yanıtları, kilometre taşı mesajları (veri setinden ayrı)
src/engine/types.ts
src/engine/time.ts              simClock, formatUtc (her zaman timeZone:'UTC')
src/engine/state.ts             createInitialState
src/engine/validate.ts          validateCommand → Rejection[]
src/engine/apply.ts             applyCommand
src/engine/launch.ts            checkLaunch, depart
src/engine/plan.ts              simulatePlan
src/engine/solver.ts            solve (DFS), isReachable
src/engine/nova.ts              diagnose, prioritize, recommendVariants, adviseQueue
src/engine/engine.test.ts       §2'deki altın değerler
src/engine/solver.test.ts
src/security/integrity.ts       sha256Hex, verifyDataset, encodePlanCode/decodePlanCode (P2)
src/state/store.tsx             reducer + context + geçmiş (undo)
src/components/                 TopBar, ModuleGrid, ModuleCard, Sparkline, AlertsPanel,
                                ActionBoard, ActionCard, PlanQueue, ResourceChart, NovaPanel,
                                VariantTable, ReadinessTree, BotsPanel, InventoryPanel, CrewPanel,
                                LaunchButton, FinaleOverlay, ReturnScene3D (lazy), Snowfall,
                                Starfield, LiveRegion/Toast, ErrorBoundary
CLAUDE.md                       proje kuralları (§9.2)
PLAN.md                         bu dosyanın kopyası
```

---

## 5. Simülasyon motoru: kesin şartname

### 5.1 Tipler (`engine/types.ts`)
```ts
export type ModuleStatus = 'critical' | 'degraded' | 'blocked' | 'nominal';
export type Skill = 'electrical' | 'mechanical' | 'diagnostic' | 'calibration';
export interface Command { bot_id: string; action_id: string }   // VERI_SETI.md'deki biçim
export interface ModuleState { status: ModuleStatus; health: number; reading: number }
export interface ExecutedStep {
  command: Command; startMin: number; endMin: number; oxygenRate: number;
  energyAfter: number; oxygenAfter: number; batteryAfter: number;
  moduleChanges: Record<string, ModuleStatus>;
}
export interface SimState {
  elapsedMin: number; energy: number; oxygen: number;
  bots: Record<string, { battery: number }>;
  inventory: Record<string, number>;
  modules: Record<string, ModuleState>;
  completed: string[];            // tamamlanan action id'leri, sırayla
  log: ExecutedStep[];            // grafik ve geçmiş için
  departed: boolean; departedAtMin: number | null;
}
export type RejectCode =
  | 'ALREADY_DEPARTED' | 'UNKNOWN_ACTION' | 'UNKNOWN_BOT' | 'ALREADY_DONE' | 'SKILL_MISMATCH'
  | 'DEPENDENCY_MISSING' | 'MODULE_NOT_NOMINAL' | 'EXCLUSIVE_CONFLICT' | 'OUT_OF_STOCK'
  | 'LOW_BATTERY' | 'LOW_ENERGY' | 'DEADLINE_EXCEEDED' | 'OXYGEN_DEPLETED';
export interface Rejection { code: RejectCode; message: string; ref?: string }  // message Türkçe
export interface Warning { code: 'RESERVE_ENERGY' | 'RESERVE_OXYGEN' | 'POINT_OF_NO_RETURN'; message: string }
export type ApplyResult =
  | { ok: true; state: SimState; step: ExecutedStep; warnings: Warning[] }
  | { ok: false; rejections: Rejection[] };
```

### 5.2 Fonksiyonlar
```ts
createInitialState(data): SimState
oxygenRate(data, state): number          // life nominal ? restored(1) : faulted(2)
validateCommand(data, state, cmd): Rejection[]   // boş dizi = geçerli
applyCommand(data, state, cmd): ApplyResult
checkLaunch(data, state): { ready: boolean; checks: LaunchCheck[] }  // §6.4'teki 10 koşul
depart(data, state): { ok: true; state: SimState; arrivalMin: number } | { ok: false; failed: LaunchCheck[] }
simulatePlan(data, state, cmds): { steps: PlanStep[]; finalState: SimState; launch: ReturnType<typeof checkLaunch> }
solve(data, state, opts?: { require?: string[]; forbid?: string[] }): { commands: Command[]; finalState: SimState } | null
isReachable(data, state): boolean        // solve(...) !== null
simClock(data, min): Date                // Date.parse(meta.as_of) + min*60000
formatUtc(date): string                  // "HH:mm" — Intl ile timeZone:'UTC'. Yerel saat KULLANMA (TR=UTC+3 hatası)
```

### 5.3 Doğrulama: kontrol sırası (hepsi kontrol edilir, tüm nedenler döner)
1. `departed` → `ALREADY_DEPARTED` (varsa yalnızca bunu döndür)
2. action yok → `UNKNOWN_ACTION`; bot yok → `UNKNOWN_BOT` (varsa yalnızca bunları döndür)
3. `completed` içinde → `ALREADY_DONE`
4. bot.skills `required_skill` içermiyor → `SKILL_MISMATCH` (mesajda doğru robotu söyle)
5. her eksik `depends_on` → `DEPENDENCY_MISSING` (ref = dep id)
6. her nominal olmayan `required_nominal_modules` → `MODULE_NOT_NOMINAL`
7. `exclusive_with` içinden tamamlanmış olan → `EXCLUSIVE_CONFLICT`
8. her yetersiz parça → `OUT_OF_STOCK`
9. `battery < battery_cost` → `LOW_BATTERY`; `energy < energy_cost` → `LOW_ENERGY`
10. `elapsedMin + duration > mission.departure_deadline_min (360)` → `DEADLINE_EXCEEDED`
11. `oxygen − duration × oxygenRate(state) < 0` → `OXYGEN_DEPLETED`

Ret mesajları (`labels.ts`, şablonlu):
- ALREADY_DONE: "«{görev}» zaten tamamlandı; aynı görev ikinci kez uygulanamaz."
- SKILL_MISMATCH: "{robot} «{yetenek}» yeteneğine sahip değil. Uygun robot: {uygun}."
- DEPENDENCY_MISSING: "Önce «{bağımlılık}» tamamlanmalı."
- MODULE_NOT_NOMINAL: "«{modül}» nominal değil (şu an: {durum})."
- EXCLUSIVE_CONFLICT: "«{diğer}» zaten uygulandı; bu alternatif aynı planda kullanılamaz."
- OUT_OF_STOCK: "Stokta «{parça}» yok (gerekli {n}, mevcut {m})."
- LOW_BATTERY: "{robot} bataryası yetersiz (gerekli {n}, mevcut {m}). Şarj mümkün değil."
- LOW_ENERGY: "İstasyon enerjisi yetersiz (gerekli {n}, mevcut {m})."
- DEADLINE_EXCEEDED: "Görev {bitiş}. dakikada biter; 360 dakikalık ayrılış sınırını aşar."
- OXYGEN_DEPLETED: "Bu görev sırasında oksijen sıfırın altına iner."
- ALREADY_DEPARTED: "Kapsül ayrıldı; yeni komut verilemez."

Yetenek etiketleri: electrical=Elektrik, mechanical=Mekanik, diagnostic=Tanılama, calibration=Kalibrasyon. Durumlar: critical=KRİTİK, blocked=KİLİTLİ, degraded=DÜŞÜK, nominal=NOMİNAL.

### 5.4 Uygulama (geçerli komut)
1. `rate = oxygenRate(state)` **komuttan önceki** duruma göre alınır (life_fast/life_eco kendi süresinde 2/dk tüketir).
2. `elapsedMin += duration`, `energy −= energy_cost`, `oxygen −= duration × rate`, `bot.battery −= battery_cost`, parçalar düşülür.
3. `module_updates` uygulanır: `nominal` olursa `health = 100`, `reading = nominal_reading`. Boş `module_updates` durum değiştirmez.
4. Action id `completed`'a, adım `log`'a eklenir.
5. Uyarılar (engellemez): sonuç enerji < 30 → RESERVE_ENERGY; O₂ < 60 → RESERVE_OXYGEN; `!isReachable(yeni durum)` → POINT_OF_NO_RETURN ("Bu komuttan sonra eve dönüş artık mümkün değil").
6. Geçersiz komut **hiçbir şeyi** değiştirmez (test: önceki durumla deep-equal).
7. Telemetri ve olay kayıtları değişmez; boşta bekleme kaynak tüketmez; rastgele arıza yok.

### 5.5 Plan projeksiyonu
`simulatePlan` komutları sırayla dener. Geçersiz adım `{valid:false, rejections}` olarak işaretlenir, **durum değişmeden** sonraki adıma geçilir (kural: geçersiz komut kaynak tüketmez). Her `PlanStep` şunları içerir: `startMin, endMin, energyAfter, oxygenAfter, oxygenRate, batteryAfter, valid, rejections, reachableAfter`.

### 5.6 Çözücü (`solve`)
- DFS: her durumda tamamlanmamış her action × her bot denenir (`applyCommand` ile; aynı kurallar).
- Durum `checkLaunch().ready` ise ve `require` listesindeki tüm action'lar tamamsa aday olur, o daldan derine inilmez. `forbid` listesindekiler hiç denenmez.
- En iyi aday: önce en küçük `elapsedMin`, sonra en büyük `oxygen`, sonra en büyük `energy`.
- Güvenlik sınırı: 200.000 düğüm (pratikte birkaç bin). Sonuç yoksa `null` döner.
- Varyantlar: Hızlı = `forbid:['life_eco','comms_fix']`, Hızlı+İletişim = `forbid:['life_eco'], require:['comms_fix']`, Eko = `forbid:['life_fast','comms_fix']`, Eko+İletişim = `forbid:['life_fast'], require:['comms_fix']`. Sonuçlar §2.3 tablosuyla birebir aynı olmalı.

### 5.7 NOVA (`engine/nova.ts`, kural tabanlı, gerçek AI API yok)
- `diagnose(data)`: her modül için telemetrinin ilk ve son değeri (21:35 → 22:00), değişim, ilgili `event_log` mesajı ve bağlı görevler. Örnek: "Güç: 28 V → 19 V (25 dk'da −9 V). log_01: sigorta bölmesi taranmalı → önce scan, sonra power_fix."
- `prioritize(data, state)`: nominal olmayan modülleri neden metniyle sıralar. Puan = ayrılış için zorunlu mu (+100), durum (critical 30 / blocked 20 / degraded 10), modülün görevlerine bağımlı görev sayısı ×10, yaşam destek için O₂ ×2 bonusu (+25). Başlangıçta beklenen sıra: **Güç (kök neden, 7 görev buna bağlı) → Yaşam destek (O₂ 2 kat hızla tükeniyor) → Yönelim (110 dk'lık en uzun zincir) → Ayrılış kilidi → İletişim (opsiyonel)**.
- `recommendVariants(data, state)`: §5.6'daki 4 varyantı mevcut durumdan çözer ve tablo satırları üretir (süre, ayrılış ve varış UTC, enerji, O₂, eşik payı). Çözüm yoksa satır "Artık mümkün değil" yazar.
- `adviseQueue(data, state, queue)`: kuyruk için açıklanabilir uyarılar üretir:
  - geçersiz adımlar ve nedenleri;
  - yaşam destek adımı power_fix'ten hemen sonra değilse alternatif sırayı simüle eder: "Yaşam desteği 3. sıraya alırsan {x} O₂ kazanırsın";
  - life_eco seçildiyse: "Hızlı filtre: −25 dk, +50 O₂, ama +17 enerji harcar";
  - `reachableAfter === false` olan ilk adım: "⛔ Dönüşsüz nokta: {adım}. Kurtaran seçenek: {solve ile bulunan ilk farklı adım}";
  - projeksiyonun sonunda hazırlık durumu ve eksik koşullar.
- Veri setindeki 3 `nova_messages` metni ilgili anda gösterilir: nova_01 açılışta, nova_02 yaşam destek kartı seçilince, nova_03 iletişim kartı seçilince.
- NOVA hiçbir şeyi kendisi çalıştırmaz. "Plana yükle" yalnızca kuyruğu doldurur; çalıştırmak kullanıcının kararıdır.

---

## 6. Arayüz bileşenleri

Öncelikler: **P0** = demo bunsuz olmaz · **P1** = puanı yükseltir · **P2** = vakit kalırsa.

### 6.1 Durum deposu (`state/store.tsx`), P0
`{ current: SimState, history: SimState[], queue: Command[], executing: boolean, busyBot: string|null, finale: {arrivalMin}|null, announcements: string[] }`
Eylemler: `EXECUTE(cmd)`, `QUEUE_ADD/REMOVE/MOVE_UP/MOVE_DOWN/CLEAR/LOAD`, `UNDO` (P1), `RESET`, `DEPART`. `RESET` her şeyi `createInitialState`'e döndürür ve finali kapatır.

### 6.2 Sol sütun, P0
- **ModuleGrid / ModuleCard:** ad, durum rozeti (ikon + METİN; yalnızca renge güvenme), sağlık çubuğu %, okuma/nominal ("19 V / 28 V"), 6 noktalı **Sparkline** (SVG polyline, 21:35–22:00). Karta tıklayınca Görev Panosu o modüle filtrelenir.
- **AlertsPanel:** `prioritize` sırasıyla; her satırda önem rozeti (KRİTİK/UYARI/BİLGİ), olay kaydı mesajı ve "İlk adım: …" bağlantısı (ilgili kartı vurgular).
- **BotsPanel:** 3 robot, batarya çubuğu (sayı/başlangıç), yetenekler, durum (BOŞTA/ÇALIŞIYOR). **InventoryPanel:** 5 parça hediye kutusu ikonuyla, adet 0 olunca soluk + "Kullanıldı".

### 6.3 Orta sütun
- **ActionBoard (P0):** 9 kart, bağımlılık derinliğine göre sütunlarda: [scan] → [power_fix] → [life_fast, life_eco, attitude_fix, comms_fix] → [calibrate] → [dock_fix] → [verify]. Her kartta süre, enerji, batarya, parça, gereken yetenek ve bağımlılıklar yazar. Durum çipi: Tamamlandı ✓ / Hazır / Kilitli (ilk ret nedeni). Robot seçici varsayılan olarak doğru robotu seçer, ama 3 robot da seçilebilir (yanlış seçince ret nedeni görünür). Butonlar: **"Plana ekle"** ve **"Şimdi çalıştır"**. İkisi de her zaman tıklanabilir; geçersiz komut durumu değiştirmez, nedeni toast ve `aria-live` ile duyurulur. life_fast ve life_eco kartları "ALTERNATİF" etiketiyle yan yana durur. comms_fix kartında "OPSİYONEL · aile canlı bağlantısını açar" yazar.
- **PlanQueue (P0):** satır başına sıra no, görev, robot, saat aralığı (HH:mm–HH:mm UTC), ΔEnerji, ΔO₂ (×2/×1 hızı yazılı), robot bataryası, ✓ ya da ✗ + nedenler. P1'de "⛔ Dönüşsüz nokta" işareti eklenir. ↑/↓ ve sil butonları klavyeyle kullanılabilir. Alt özet: "Bu plan uygulanırsa: ayrılış 01:10 · varış 03:10 · Enerji 70 (≥30) · O₂ 190 (≥60) → HAZIR ✓" ya da eksik koşulların listesi. Butonlar: **"Kuyruğu çalıştır"**, "Temizle".
  - Çalıştırma: her adımda robot "ÇALIŞIYOR" olur, saat göstergesi ~1,2 sn'de start→end akar (yalnızca görsel; durum adım sonunda tek seferde değişir). İlk geçersiz adımda durur ve nedeni gösterir. Çalışan adımlar kuyruktan düşer. `prefers-reduced-motion` açıksa ya da "Anında" seçiliyse animasyon olmaz.
- **ResourceChart (P1):** iki küçük SVG grafik, O₂ (0–460, kırmızı kesikli eşik 60) ve Enerji (0–220, eşik 30). X ekseni 0–360 dk, 22:00…04:00 etiketleri, 360'ta "SON AYRILIŞ" çizgisi. Gerçekleşen adımlar düz çizgi, kuyruk projeksiyonu kesikli. Eşik altına inen bölüm kırmızı. Tuzak burada görünür hale gelir.

### 6.4 Sağ sütun
- **ReadinessTree + liste (P0 liste, P1 ağaç):** `checkLaunch`'un 10 koşulu:
  1. Kapsül hazır ve ayrılmadı · 2. Güç nominal · 3. Yaşam destek nominal · 4. Yönelim nominal · 5. Ayrılış kilidi nominal · 6. Dönüş kontrol listesi (verify) tamam · 7. Mürettebat 4/4 güvende · 8. Enerji ≥ 30 · 9. O₂ ≥ 60 · 10. Geçen süre + 120 ≤ 480 (varış ≤ 06:00)

  Başlangıçta 5/10 ışık yanar (1, 7, 8, 9, 10). SVG ağaçta her ışık bir koşul. Yanınca altın, değilse sönük gri olur; tıklayınca/hover'da etiket görünür. Yanında aynı koşulların metin listesi durur (✓/✗ + değer; erişilebilirliğin asıl kaynağı bu liste). 10/10 olunca yıldız yanar ve Ece'nin mesajı belirir.
- **NovaPanel (P0: diagnose + prioritize + nova_messages; P1: VariantTable + adviseQueue + Dönüşsüz Nokta):** NOVA "konuşma balonları" halinde. **VariantTable** satırlarında "Plana yükle" butonu var; önerilen satır işaretli.
- **CrewPanel (P1):** 4 astronot kartı (ad, rol, GÜVENDE). Kilometre taşlarında aile mesajı toast + kartta görünür: Güç nominal → Ece, Yaşam destek nominal → Mert, Yönelim nominal → Selin, Ayrılış → Deniz. comms_fix tamamlanınca "Dünya'dan canlı yanıtlar" bölümü açılır (`story.ts`, kurgusal):
  - Deniz'e: "Masada senin yerin hazır, komutan."
  - Ece'ye: "Işıklar açık, söz. Yıldız seni bekliyor."
  - Mert'e: "Sıcak çikolata ocakta, marşmelovlar hazır."
  - Selin'e: "Hikâyelerini dinlemek için sabırsızlanıyoruz."
- **LaunchButton (P0):** `checkLaunch().ready` değilse pasif ve altında eksik koşullar yazılı. Hazırsa parlayan "AYRILIŞ ONAYI — Kapsülü ayır" butonu. Tıklanınca onay diyaloğu çıkar: "Ayrılış {HH:mm} UTC, varış {HH:mm} UTC. Onaylıyor musunuz?" (insan onayı). Ardından `depart`.

### 6.5 Final (P0 basit, P1 3D)
- **FinaleOverlay (P0):** tam ekran. "Kapsül ayrıldı 01:10 UTC → Varış 03:10 UTC · Noel sabahından 2 sa 50 dk önce evde". Görev özeti: süre, kalan enerji/O₂, robot bataryaları, kullanılan parçalar, yapılan seçimler (Hızlı/Eko, İletişim). 4 aile mesajı sırayla belirir. CSS kar + altın konfeti. **"Yeniden dene (Sıfırla)"** butonu.
- **ReturnScene3D (P1, en fazla 45 dk):** `React.lazy(() => import('./ReturnScene3D'))`, `ErrorBoundary` ve WebGL kontrolüyle; hata olursa P0 overlay tek başına çalışır. İçerik: 2000 noktalı yıldız alanı (`Points`), mavi Dünya küresi + arkadan aydınlatmalı atmosfer kabuğu (`BackSide`, additive), küçük istasyon (torus + kutu), koni kapsül. Kapsül ~6 sn'de istasyondan Dünya'ya `QuadraticBezierCurve3` boyunca iz bırakarak süzülür; kamera yavaşça döner. **Dış doku/görsel dosyası yok** (CSP ve hız için). Unmount'ta `renderer.dispose()` ve `cancelAnimationFrame` çağrılır.

### 6.6 Tema ve erişilebilirlik (P0 kuralları, P1 süsleri)
- Renkler: arka plan derin lacivert `#0B1020`, paneller `#121A33`, buz mavisi vurgu `#7DD3FC`, çam yeşili `#2F855A`, altın ışık `#FBBF24`, kar beyazı `#F8FAFC`.
- **Kırmızı yalnızca kritik alarm** içindir (`#F87171` + ⛔ + "KRİTİK" metni). Uyarı turuncu `#FB923C` + ⚠ + "UYARI", nominal yeşil `#4ADE80` + ✓. Noel süsü olarak kırmızı **kullanılmaz**, böylece alarmlar süslerle karışmaz (jüri kuralı: "kritik uyarılar dekorasyondan daha okunaklı").
- Starfield: CSS radial-gradient katmanları. Snowfall: 30–40 CSS animasyonlu tanecik, `pointer-events:none`, düşük opaklık. `prefers-reduced-motion`'da ikisi de durur.
- Erişilebilirlik: hepsi gerçek `<button>`, görünür focus halkası, kontrast ≥ 4.5:1, metin ≥ 14px, sayılar `tabular-nums`. Ret ve sonuç duyuruları `aria-live="polite"`, kritik olanlar `assertive`. SVG'lerde `role="img"` + `aria-label`.

### 6.7 Claude'un ek önerileri (takım plan onayında çıkarabilir; vakit yoksa kesme kurallarına tabi)
1. **Senaryo ön ayarları (P1, 15 dk, Faz 3):** NOVA panelinde iki buton: "Tuzağı göster" (kuyruğa scan, power_fix, attitude_fix, calibrate, dock_fix, comms_fix yükler) ve "Optimal planı yükle" (§2.2). İkisi de yalnızca `QUEUE_LOAD` yapar, hiçbir şeyi çalıştırmaz. Canlı demoda 6 kart tek tek sürüklenmez, tek tıkla tuzak gösterilir. Jüri kendisi denemek isterse de kolaylık olur.
2. **Görev karnesi (P1, 20 dk, Faz 4, finalin içinde):** Kullanıcının sonucunu NOVA'nın aynı seçimler için bulduğu en iyi sıralamayla karşılaştırır. Süre yalnızca hangi görevlerin seçildiğine bağlıdır, sıraya bağlı değildir; oksijen ise sıraya bağlıdır. Bu yüzden karne iki satırdır:
   - **Seçimler:** "Hızlı filtre ✓ (−25 dk, +50 O₂) · İletişim onarıldı (aileler için +20 dk, bilinçli tercih)".
   - **Sıralama verimliliği:** "O₂ 190 / en iyi 190". Altın ★ sayısı: aynı görev seti için en iyi O₂'ye eşitse 3★, en fazla 50 eksikse 2★, daha fazla eksikse 1★.
   Böylece "kararların sonuçları" finalde sayıyla gösterilir.
3. **Brifing şeridi (P2, 10 dk, Faz 5):** TopBar'ın altında kapatılabilir tek satırlık şerit: "① Alarmları incele → ② Plan kur ve NOVA'ya danış → ③ Ağacın 10 ışığını yak, kapsülü ayır". Modal veya giriş ekranı değildir; uygulama doğrudan görev ekranında açılır.
4. **Formül görünürlüğü (P0, Faz 2'de PlanQueue içinde):** ΔO₂ hücresinde hesap açıkça yazar: "−60 (30 dk × 2/dk)". Jüri sayıların nereden geldiğini görür.

---

## 7. Zaman çizelgesi ve kesme kuralları (6 saat)

| Saat | Faz | İçerik | Bitti sayılır |
|---|---|---|---|
| 0:00–0:20 | **Faz 0 Kurulum** | Node kurulumu, Vite iskeleti, bağımlılıklar, veri kopyası, CLAUDE.md, PLAN.md, git init | `npm run dev` açılıyor; `npm test` çalışıyor |
| 0:20–1:20 | **Faz 1 Motor** | §5.1–5.6 + testler (§11.1) | Tüm motor testleri yeşil |
| 1:20–3:00 | **Faz 2 Ana ekran (P0)** | store, TopBar, ModuleGrid, Alerts, ActionBoard, PlanQueue, Bots, Inventory, hazırlık listesi, LaunchButton, basit Finale, Reset, `_headers` | Optimal plan elle kurulup çalıştırılıyor → final açılıyor → Sıfırla çalışıyor |
| ~3:00 | **İlk deploy** | `npm run build` → Netlify drop | Canlı URL gizli sekmede açılıyor |
| 3:00–4:15 | **Faz 3 Strateji (P1)** | NOVA (diagnose/prioritize/varyant/adviseQueue/Dönüşsüz Nokta), ResourceChart, ReadinessTree SVG, CrewPanel + kilometre taşları + iletişim yanıtları, Undo | §11.2 demo senaryosu baştan sona çalışıyor |
| 4:15–5:00 | **Faz 4 Tema + 3D + Güvenlik** | Starfield, kar, ReturnScene3D (lazy), SHA-256 rozet | 3D hata verirse 2D final yine çalışıyor |
| 5:00–5:30 | **Faz 5 Cila** | a11y turu, 1280×720 kontrolü, hata düzeltme, sunum provası. P2 yalnızca vakit varsa: plan kodu dışa/içe aktarma, Web Audio jingle (varsayılan sessiz) | Konsolda hata yok |
| 5:30–6:00 | **Faz 6 Teslim** | **Yeni özellik YOK.** Son build, deploy, gizli sekme testi, header kontrolü | §11.3 maddeleri tamam |

**Kesme kuralları:**
- 3:00'te P0 bitmediyse: ReturnScene3D ve P2'nin hepsi iptal, ağaç yerine liste kalır.
- 4:15'te Faz 3 bitmediyse: 3D iptal, Faz 4 yalnızca tema + SHA-256 + görev karnesi. Senaryo ön ayarları (§6.7-1) **kesilmez**, demo onlara dayanıyor.
- 5:30'da özellik dondurma. Bu kural pazarlık konusu değil.

**Paralel çalışma (opsiyonel, takım birden fazla bilgisayar kullanıyorsa):** Faz 1'in `types.ts` dosyası commit'lendikten sonra bir kişi `ReturnScene3D.tsx`'i (props: `arrivalUtc: string; onDone?: () => void`) ayrı yazabilir, bir kişi de sunumu hazırlayabilir. Motor ve ana ekran tek kişide kalmalı.

---

## 8. Güvenlik (SHA-256 + CSP)

Dürüst çerçeve: sitede login, parola ve sunucu olmadığı için PBKDF2'nin koruyacağı bir şey yok. Gerçek koruma şunlardan gelir: (1) katı CSP, harici script yok, (2) kullanıcı girdisi hiç HTML olarak yorumlanmaz, (3) dışarıdan gelen plan kodu beyaz listeyle doğrulanır, (4) anahtar ve ağ isteği yok. SHA-256 bütünlüğü ve sürüm uyumunu gösterir. Gizli anahtar olmadığı için **imza değildir**; kodda ve sunumda bu açıkça söylenir.

1. **`public/_headers` (P0, 5 dk)**, Netlify'ın tüm yollar için uygulayacağı başlıklar:
```
/*
  Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'; upgrade-insecure-requests
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()
  Cross-Origin-Opener-Policy: same-origin
  Strict-Transport-Security: max-age=31536000
```
   `frame-ancestors` / `X-Frame-Options` bilerek **eklenmedi**: jüri platformu siteyi iframe içinde açarsa demo bozulmasın.
2. **Kod kuralları (P0):** `dangerouslySetInnerHTML`, `innerHTML`, `eval` ve `new Function` yasak. Harici CDN, font ve analitik yok. API anahtarı yok. `index.html`'de inline script yok.
3. **Veri seti parmak izi (P1, 15 dk):** `security/integrity.ts` → `sha256Hex(text)` (`crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))`). `EXPECTED_DATA_SHA256 = '3fbd2a7819eabf2f8966b89bf8dafcd22897342dbd4fc22523201c9791b7f22d'` (Masaüstü'ndeki dosyanın gerçek özeti; dosya `cp` ile kopyalanmalı). Footer'da "Veri seti SHA-256: 3fbd2a78… ✓ doğrulandı". Eşleşmezse turuncu uyarı gösterilir, uygulama yine çalışır. `crypto.subtle` yoksa (http LAN adresinden açılmışsa) "doğrulanamadı (güvenli bağlam yok)" yazılır, **çökme olmaz**.
4. **Plan kodu (P2, 30 dk):** "Planı paylaş" kuyruğu `AUR26.<base64url(JSON{v:1,d:hash[0..16],c:[[bot,action],…]})>.<sha256(payload)[0..16]>` biçimine çevirip panoya kopyalar. "Plan kodu yükle" girişi sırayla: uzunluk ≤ 2000 → try/catch decode → checksum → veri seti hash öneki → bot/action id beyaz listesi → en fazla 12 komut. Bunlardan geçerse kod yalnızca **kuyruğa** yüklenir, çalıştırılmaz.
5. **Teslim öncesi:** `npm audit --omit=dev` ve canlı sitede `curl -sI` ile başlık kontrolü (§11.3).

---

## 9. Medium modele devir

### 9.1 Nasıl başlatılır
Plan onaylanınca modeli/efor ayarını **Medium**'a çevirip şunu yazın: "PLAN.md'yi uygula, Faz 0'dan başla." İsterseniz her fazı ayrı mesajla da verebilirsiniz:
- "Faz 0'ı uygula." → "Faz 1'i uygula; §11.1 testlerinin hepsi geçmeli." → "Faz 2'yi uygula." → …

### 9.2 Faz 0 adımları (kesin komutlar)
1. `brew install node` → `node -v` (≥ 20 olmalı).
2. `cd ~/Desktop && npm create vite@latest aurora-26 -- --template react-ts` (soru sorarsa "install and start now" seçeneğine **hayır** de; komut takılırsa `--no-interactive` ekleyerek tekrar dene). Oturumu `~/Desktop/aurora-26` klasörüne taşı.
3. `npm i three && npm i -D @types/three tailwindcss @tailwindcss/vite vitest`
4. `vite.config.ts`: `plugins: [react(), tailwindcss()]`; `src/index.css`: `@import "tailwindcss";` + `@theme` renk token'ları (§6.6). `package.json` scripts: `"test": "vitest run"`.
5. `cp ~/Desktop/space_station.json src/data/space_station.json` ve `shasum -a 256 src/data/space_station.json` çıktısı `3fbd2a78…f22d` olmalı.
6. Bu planı `PLAN.md` olarak kopyala. `CLAUDE.md` yaz (kısa):
   - Proje amacı + `npm run dev | test | build | preview` komutları.
   - Değişmez kurallar: motor saf ve immutable; §5.3 kontrol sırası; O₂ hızı komuttan önceki duruma göre; geçersiz komut hiçbir şey tüketmez; saat her zaman UTC; `space_station.json` değiştirilmez.
   - Yasaklar: innerHTML / dangerouslySetInnerHTML / eval, harici CDN/font/ağ, login ekranı, gerçek saat kullanımı.
   - UI Türkçe; kırmızı yalnızca kritik alarm; durumlar ikon + metinle gösterilir.
7. `git init && git add -A && git commit -m "chore: scaffold"`. Her faz sonunda yerel commit at. GitHub'a push yalnızca takım isterse.
8. Vite demo içeriğini (sayaç, logolar) temizle. `index.html`: `lang="tr"`, `<title>Aurora-26 · Eve Dönüş Görev Kontrolü</title>`.

---

## 10. Sunum (5 dk) ve demo senaryosu

1. **Problem (30 sn):** 22:00 UTC, 4 astronot, 3 kritik arıza, 360 dakika. Asıl risk görünmüyor: oksijen. Yanlış sırayla yapılan her onarım Noel'i kaçırtabilir.
2. **Çözüm (45 sn):** Görev kontrol paneli + açıklanabilir NOVA + Hazırlık Ağacı. Her komut 11 kuralla doğrulanıyor, her plan saniyesinde simüle ediliyor.
3. **Canlı demo (3 dk):**
   1. Alarmlar → NOVA: "Kök neden güç, 7 görev buna bağlı" (telemetri 28 V → 19 V).
   2. Yanlış robot denemesi (PATCH → attitude_fix) → ret nedeni görünür.
   3. "Tuzağı göster" ön ayarı (§6.7-1) → NOVA: dock_fix'ten sonra "Yalnızca hızlı filtre kurtarır", comms_fix satırında **⛔ Dönüşsüz nokta**, O₂ grafiği kırmızıya döner.
   4. NOVA varyant tablosu → "Hızlı + İletişim"i (03:30) ya da "Hızlı"yı (03:10) **Plana yükle** → çalıştır → ağaç ışıkları tek tek yanar, aile mesajları gelir.
   5. AYRILIŞ ONAYI → 3D dönüş → varış 03:10 → aile mesajları → görev karnesi (3★) → Sıfırla.
4. **Sonraki adım (30 sn):** paralel robot görevleri, rastgele yeni arızalar (ayrı senaryo modu), gerçek telemetri akışı, çoklu kullanıcı görev kontrolü.

---

## 11. Doğrulama

### 11.1 Birim testleri (`npm test`, Vitest)
- İlk komut `scout/scan` → E=212, O₂=430, SCOUT=42, t=15 (VERI_SETI.md örneği).
- §2.2 optimal plan: her adımın t/E/O₂/batarya değerleri tabloyla birebir; son durumda `checkLaunch().ready === true`; `depart` → arrivalMin = 310, `formatUtc(simClock(310)) === '03:10'`, `formatUtc(simClock(190)) === '01:10'`.
- §2.3 dört varyant: `solve` sonuçları süre/E/O₂ olarak tabloyla aynı.
- §2.4 eko-son tuzağı → O₂=45, `ready === false`, başarısız koşul yalnızca oksijen. Dönüşsüz nokta: 5 adım sonrası `isReachable === true`; `comms_fix` sonrası `false`; `solve(...)` ilk komutu `life_fast`.
- §2.5'teki her geçersiz komut beklenen kodları döndürüyor ve durum deep-equal olarak değişmiyor.
- Sentetik testler: `elapsedMin=350` + scan → `DEADLINE_EXCEEDED`; SPARK bataryası 10 + power_fix → `LOW_BATTERY`; ayrıldıktan sonra komut → `ALREADY_DEPARTED`.
- `sha256Hex(raw) === EXPECTED_DATA_SHA256`.
- `simulatePlan` geçersiz adımda kaynak tüketmeden devam ediyor.
- "Tuzağı göster" kuyruğu projeksiyonunda: dock_fix adımı `reachableAfter === true`, comms_fix adımı `reachableAfter === false`.
- Görev karnesi: §2.2 optimal plan 3★; eko-son sırası aynı görev setinin en iyi O₂'si (140) ile kıyaslanınca ayrılamadığı için karne gösterilmez. "Hızlı" ama yaşam destek 3 adım geç yapılmış sıra (O₂ 95) → 1★ (95 < 190 − 50).

### 11.2 Elle uçtan uca kontrol (`npm run build && npm run preview`, uygulamada yerleşik tarayıcı ile)
- §10'daki demo senaryosu baştan sona hatasız çalışıyor, konsolda hata yok.
- Sadece klavyeyle (Tab/Enter) bir komut plana eklenip çalıştırılabiliyor.
- 1280×720'de taşma yok, kritik alarmlar okunaklı. `prefers-reduced-motion` açıkken animasyon yok.
- Sıfırla her şeyi başa alıyor; Geri al son komutu geri alıyor.

### 11.3 Canlıda (Netlify)
- `npm run build` hatasız → `dist` klasörü app.netlify.com/drop'a sürüklenir (Netlify hesabını takım kendisi açar).
- `curl -sI https://<site>.netlify.app | grep -iE 'content-security|nosniff|referrer'` → başlıklar geliyor.
- Gizli sekmede açılıyor: login yok, veri yükleniyor, footer'da SHA-256 ✓ var, DevTools'ta CSP ihlali yok, 3D final çalışıyor, Sıfırla çalışıyor.
