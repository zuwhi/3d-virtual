# Audit 3D Company Map

Audit model `virtual-company` terhadap empat referensi: render 3D (patokan utama), foto satelit, foto drone, dan site plan.

## 1. Metode pengukuran

| Sumber | Dipakai untuk |
| --- | --- |
| Foto satelit | Posisi dan ukuran footprint (sumber utama, karena foto kondisi nyata) |
| Site plan | Nama/fungsi gedung (label A–Z), pembagian hall baris utama, kedalaman hall 100 m |
| Render (patokan) | Bentuk atap, jumlah bay, panel surya, warna, barrel vault, pilaster, sabuk hijau |
| Foto drone | Konfirmasi bentuk atap, monitor bubungan, vault antar-hall, estimasi tinggi |

- Foto satelit terputar **±4,9° searah jarum jam** terhadap grid bangunan (tepi depan baris utama turun 45 px dalam 530 px). Foto sudah diluruskan sebelum diukur.
- Skala: kedalaman hall baris utama = 100 m (label plan "…X100 M", dikonfirmasi oleh lebar truk di foto drone ±2,5 m). Di satelit yang sudah diluruskan, kedalaman itu = 299 px, jadi skalanya **3,0 px/m**. Lebar baris utama = 707 px = **236 m**.
- Site plan sedikit melar secara horizontal (±8%) dibanding satelit. Posisi hall dari plan diskalakan agar total lebarnya 236 m, lalu dicek ke posisi strip vault di satelit. Selisihnya ≤ 3,6 m.
- Sistem koordinat tetap seperti sebelumnya: meter, x barat→timur, z utara→selatan, sudut putar positif = berlawanan jarum jam dilihat dari atas. **Titik asal**: sudut barat laut baris hall utama (dinding barat F, dinding utara E–A).
- Tinggi tidak tercantum di referensi mana pun. Tinggi diestimasi dari foto drone (sudut pandang ±42°): tinggi talang hall besar ±8–9 m. Tinggi yang sudah ada di model dipertahankan bila masih masuk akal.

## 2. Temuan

### Skala dan tata letak umum
1. **Seluruh model ±0,68× terlalu kecil.** Hall utama 22×69 m (nyata ±29–42×100 m), baris utama 162 m (nyata 236 m).
2. **Batas lahan** berupa persegi 264×260 m. Aslinya poligon tidak beraturan ±340×360 m: sayap barat menonjol, kluster utara (P, H/I) menjorok ke utara, ada coakan di timur laut, dan batas selatan miring mengikuti jalan umum.
3. **Gerbang** ada di x=80–94, berupa gerbang geser biru dengan palang. Di render: pagar depan lurus berpilar putih dengan teralis gelap, pos jaga 1 lantai di selatan N dengan pintu pejalan kaki di sisi baratnya, kanopi putih di timur N, jalan masuk kendaraan di antara kanopi dan kantor R, drop-off setengah lingkaran di depan portico, dan jalur taman berpohon di sepanjang pagar.
4. Shelter motor, posisi parkir mobil, dan sebagian petak sawah tidak ada di referensi (karangan).

### Baris utama (F, E, D, C, B, A)
5. Model memakai 6 hall identik 22 m. Aslinya lebar hall berbeda-beda: F 34,5 m (dinding utaranya mundur 13 m, jadi hanya 87 m), E 41,6, D 42,2, C 33,3, B 29,4, A 32 m.
6. Kanopi antar-hall berupa atap kaca berpelana. Render dan drone menunjukkan **atap lengkung (barrel vault) biru berusuk putih**.
7. Dinding hall putih. Render: biru dengan **pilaster putih vertikal** dan deretan jendela kecil (A berdinding putih).
8. Kemiringan atap dibatasi naik maksimum 4,2 m, terlalu landai untuk bentang 30–42 m dibanding foto.

### Kluster utara
9. `production-b` (60×72 m, putar 14°, 4 bay). Aslinya **H** (3 bay, 54×90 m), lalu vault, lalu **I** (1 bay, 29×99 m), diputar 13,5°.
10. Tidak ada **deretan 5 gedung kecil** di jalan utara H/I (terlihat jelas di render).
11. `printing` (26×32, putar 22°). Aslinya gedung **P** 38,6×43 m, putar 6°, 2 bay **dengan panel surya**.
12. `maintenance` (24×22, putar 22°). Aslinya dua gedung memanjang timur–barat: **L1** (49×12 m, panel surya) dan **L2** (35×20 m), ditambah satu gedung kecil di utara.
13. `sample-room` (Z) 26×14. Aslinya 40,7×25 m.
14. `utility` 46×10. Aslinya deret utara sepanjang x 140–230, ditambah gedung kecil 1 dan 2 di utara E.

### Sayap barat (J, Q)
15. `material-warehouse` 48×48, 3 bay. Aslinya **J** (20 m, 1 bay), lalu vault, lalu **Q** (48,6 m, 2 bay), pada x −77…−5, z −21…52, dengan **panel surya di sisi barat** setiap bay.

### Baris selatan
16. `chemical-store` (X) 17×38. Aslinya 24×53 m.
17. `warehouse-a` (T/U) 24×54 dan `warehouse-b` (S) 25×54. Aslinya 37×76,5 dan 37,7×77,5 m, **atap penuh panel surya**, dihubungkan 2 jembatan kecil.
18. `packing` (N) 15×58 dengan kantor depan. Aslinya 18,7×77,5 m, tanpa kantor depan.
19. `canteen` (M) 40×22 berkaca. Aslinya 52×33 m dengan **grid panel surya**.
20. `main-office` (R) 38×21, atap gelap. Aslinya 51×30 m, 3 lantai, **atap perisai biru navy**, portico depan.
21. Gedung yang hilang: **Y** (gudang kecil di depan F), **W** (Mabes, atap perisai abu-abu), **V** (IPAL: bak dan tangki), **pos jaga**, **gedung memanjang timur** (13,7×52 m), **gedung "B" dua courtyard** (18×30 m), dan deret sisi timur (7, 8, 10/12).
22. `security-post` dan `boiler-house` tidak sesuai dengan gedung nyata mana pun di posisinya.

### Lingkungan
23. Jalan generik. Aslinya: halaman depan 19 m antara baris utama dan baris selatan, jalan lingkar, dan gang di antara hall selatan.
24. Tidak ada **dua sabuk hijau berpohon** yang mengapit kantin/kantor, dan taman berpohon antara M dan R tidak ada.
25. Warna atap/dinding lebih kusam dari referensi. Atap di render berwarna biru langit cerah.

## 3. Rencana perbaikan

1. **Data** (`lib/virtual-company/buildings.ts`): ganti posisi/ukuran semua gedung ke meter nyata. Setiap gedung tetap satu entri dengan `id` sendiri (bisa diedit terpisah). Tambahkan opsi `solar`, `roof`, `cladding`, serta jenis baru `vault`, `courtyard`, `treatment`.
2. **Geometri** (`buildingModels.ts`): panel surya per sisi atap, pilaster dan jendela di dinding gable, garis kuning di sekeliling hall, barrel vault berusuk, gedung courtyard, IPAL, atap perisai berwarna navy/abu-abu, kemiringan atap ±15,6°.
3. **Lahan** (`siteLayout.ts`, `companyConfig.ts`): batas poligon nyata, jalan (termasuk yang diputar), gerbang di pos jaga, sabuk hijau, taman, pohon, sawah di luar pagar. Hapus shelter motor; pindahkan parkir mobil ke depan kantor R.
4. **Render lingkungan** (`CampusEnvironment.tsx`, `meshBuilder.ts`): lantai poligon cekung, jalan berputar, pagar mengikuti poligon dengan celah gerbang.
5. **Kolisi** (`collision.ts`): vault bisa dilewati (lorong beratap), dan pengunjung dibatasi di dalam poligon pagar.
6. **Minimap**: gambar poligon lahan, jalan berputar, dan vault.
7. **Validasi**: tumpang-tindih footprint di atas foto satelit yang sudah diluruskan, ditambah tangkapan layar 3D dari atas dan dari sudut render.

Teknologi dan fitur yang sudah ada (mode jalan/terbang, orang pertama/ketiga, minimap, HUD, bayangan, material prosedural) tidak diubah.

## 4. Ketidakpastian

- Tinggi bangunan adalah estimasi dari foto drone, bukan ukuran.
- Plan dan satelit berbeda ±12% pada kedalaman baris selatan. Yang dipakai satelit (kondisi nyata).
- Pagar selatan di satelit sedikit miring mengikuti jalan umum. Atas permintaan, area gerbang mengikuti render: pagar lurus di z=211, dan kantor R sedalam 23 m (sesuai proporsi render, bukan 30 m dari satelit) supaya drop-off dan taman depan muat.
- Tepi utara H lebih pendek daripada I (bentuk trapesium di satelit). Dimodelkan sebagai dua persegi panjang dengan kedalaman berbeda.
- Gedung-gedung kecil (< 10 m) bergeser ±2 m karena resolusi satelit.

## 5. Jarak antar-gedung (`LAYOUT_SPREAD`)

Atas permintaan, jarak antar-gedung diperlebar dengan satu faktor di `lib/virtual-company/buildings.ts` (`LAYOUT_SPREAD = 1.15`). Semua posisi tetap ditulis sesuai hasil ukur, lalu direnggangkan dengan faktor itu.

- Ukuran gedung tidak berubah. Jalan, taman, deret pohon, pagar, dan gerbang ikut direnggangkan sehingga celah otomatis melebar ±15%.
- Gedung yang ditandai `anchor` tetap sejajar: depan baris utama, sayap barat, dan H/I sejajar di sisi selatan, sedangkan baris selatan sejajar di sisi utara.
- Lorong beratap (`joins`) dihitung ulang supaya pas dengan celah baru.
- `LAYOUT_SPREAD = 1` mengembalikan tata letak persis sesuai hasil ukur.

## 6. Pagar keliling

Atas permintaan, pagar mengikuti foto pagar asli dari jalan. Bentuknya: tembok panel beton pracetak abu-abu kusam setinggi ±2,4 m, pilaster tiap ±3,6 m, balok penutup dengan lis horizontal di bawahnya, pondasi batu kali, dan tiga utas kawat berduri pada tiang besi yang miring ke luar. Gerbang kendaraan memakai pilar beton dengan daun teralis besi, dan pintu pejalan kaki memakai pilar beton dengan tangga ke trotoar.
