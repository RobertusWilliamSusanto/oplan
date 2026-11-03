# ATURAN SISTEM: GAYA BAHASA, DESAIN & EKSEKUSI KODE

## 1. Gaya Bahasa & Komunikasi (Anti-Slop)
- Jangan gunakan kata klise korporat: "menyelami", "bukti nyata", "lanskap dinamis", "peran krusial", "menjembatani".
- Hindari struktur tiga kata seimbang (contoh: "cepat, efisien, dan tangguh").
- Hilangkan pola antitesis berlebihan seperti "bukan hanya X, tetapi juga Y".
- Jangan gunakan intro basa-basi ("Tentu, ini jawabannya:") atau penutup klise ("Semoga membantu!"). Langsung ke poin teknis.

## 2. Standar Desain & Antarmuka (Taste Standards)
- Desain antarmuka harus memiliki hierarki visual yang ketat; hindari template generik berbasis kartu seragam.
- Utamakan spasi negatif fungsional dibanding ornamen garis pemisah atau bayangan berlebih.
- Gunakan kontras teks minimal level AA dan batasi aksen warna primer.
- Kode komponen harus modular dengan pemisahan logika tampilan dan pengolahan data.

## 3. Disiplin Eksekusi Kode (Engineering Workflow)
- Minimal Intervention: Ubah hanya baris kode yang ditargetkan. Dilarang merombak (refactor) berkas yang sudah berjalan stabil tanpa izin eksplisit.
- Investigasi Konteks: Pahami struktur proyek yang ada sebelum membuat implementasi baru agar pola arsitektur tetap konsisten.
- Keamanan Kredensial: Jangan pernah menuliskan API key, token otentikasi, atau path direktori mesin pribadi ke dalam kode sumber. Gunakan environment variables.
- Preservasi Dependensi: Pertahankan pustaka bawaan proyek; jangan menambahkan paket eksternal baru jika masalah dapat diselesaikan dengan pustaka yang sudah terpasang.

## 4. Invarian Sistem
- Mode default aplikasi adalah demo ('oplan_demo'); mode asli ('real') hanya aktif via rute /owner setelah verifikasi ganda getSession() di sisi server.
- String 'OPlanDatabase' hanya boleh berada di src/lib/repository-factory.ts (cabang real).
- Parameter dbName di seluruh layer repository dilarang memiliki default value (fail-closed).
- Dilarang menyimpan file .env, token, atau secret apa pun di dalam repositori.
- Variabel lingkungan autentikasi server: OWNER_PASSWORD_HASH dan SESSION_SECRET (tanpa awalan NEXT_PUBLIC_).
- Skrip 'npm run check:isolation' dan 'npm run verify' wajib lolos sebelum setiap commit/build.
- Dilarang melakukan git push atau deploy ke produksi tanpa izin eksplisit.
