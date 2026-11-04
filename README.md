This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Mode Aplikasi & Keamanan

Aplikasi berjalan dalam mode **Demo** secara default untuk pengunjung publik (menggunakan IndexedDB terisolasi `oplan_demo` dengan data contoh lokal).
Mode **Asli** (mengakses database catatan pribadi `OPlanDatabase` di browser) hanya dibuka bagi pemilik melalui gerbang login `/login` dengan autentikasi berbasis environment variable `OWNER_PASSWORD_HASH` dan `SESSION_SECRET` di sisi server.

> **Peringatan**: Data asli tersimpan di IndexedDB `OPlanDatabase` pada browser per origin (`http://localhost:3000`). Mode demo tidak pernah membaca atau menulis ke database asli.

## Login Pemilik

Autentikasi pemilik dirancang sederhana, fail-closed, dan tanpa database eksternal:
1. **Pembuatan Kredensial**: Jalankan perintah CLI interaktif berikut untuk menghasilkan hash kata sandi dan token sesi rahasia:
   ```bash
   npm run hash:password
   ```
2. **Konfigurasi Environment Variable**:
   - Di lingkungan lokal, simpan nilai ke `.env.local` (berkas ini diabaikan oleh Git):
     ```env
     OWNER_PASSWORD_HASH=scrypt:32768:8:1:<salt>:<hash>
     SESSION_SECRET=<kunci_rahasia_32_karakter_atau_lebih>
     ```
   - Di platform Vercel, pasang variabel lingkungan `OWNER_PASSWORD_HASH` dan `SESSION_SECRET` pada target **Production** dan **Preview**.
3. **Penerapan Perubahan**: Lakukan redeploy aplikasi setiap kali ada pembaruan variabel lingkungan di platform hosting agar konfigurasi baru aktif.
4. **Pencabutan Sesi (Revocation)**: Untuk mencabut seluruh sesi pemilik yang sedang aktif di semua perangkat, ubah nilai `SESSION_SECRET`.
5. **Keterbatasan & Batas Keamanan**:
   - **Data per perangkat**: Data IndexedDB tersimpan lokal di browser masing-masing perangkat. Gunakan fitur ekspor/impor cadangan JSON untuk sinkronisasi antar perangkat.
   - **Bukan enkripsi at-rest**: Kata sandi berfungsi sebagai gerbang mode, bukan kunci enkripsi database browser.
   - **Mekanisme Logout**: Logout dijalankan melalui Route Handler `POST /api/logout` yang idempoten (HTTP 303 ke `/`) dan menghapus cookie `oplan_session` (`Path=/`, `Max-Age=0`). Permintaan dilindungi dari CSRF melalui verifikasi kesesuaian header `Origin` dengan `Host` serta pengecekan `Sec-Fetch-Site`.
   - **Pencabutan cookie**: Logout menghapus cookie sesi di browser lokal via `/api/logout`. Token sesi yang dicuri sebelum logout tetap sah secara kriptografis sampai masa berlaku habis (TTL 14 hari) atau `SESSION_SECRET` diperbarui.
   - **Rate Limiting**: Mitigasi brute force di tingkat aplikasi menerapkan artificial delay $\ge 600\text{ ms}$. Untuk perlindungan tingkat infrastruktur produksi, pasang rate limiting manual pada Vercel Firewall / WAF (target path `/login`, method `POST`).

## Skrip Verifikasi & Pengujian

- `npm run verify`: Menjalankan rantai verifikasi lengkap sebelum commit (`check:isolation` + `test:auth` + `test:backup` + `tsc --noEmit` + `lint`).
- `npm run test:http`: Menjalankan suite pengujian integrasi HTTP dan invarian proxy end-to-end. Memerlukan build produksi terlebih dahulu (`npm run build`).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.
