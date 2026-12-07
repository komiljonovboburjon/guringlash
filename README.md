# Guringlash: ovozli til ustozi

Bir nechta tilni (koreys, ingliz, yapon, xitoy, turk, rus, nemis, frantsuz, ispan, italyan, arab) o'rganish uchun AI ustoz. Ustoz ovoz bilan gapiradi, xatolarni tuzatadi va har bir avatar o'z ovozi va xarakteriga ega.

## Tuzilishi
- `web/`: veb ilova va server (Node.js 20.6+). Batafsil: `web/README.md`.
- `android/`: APK manbasi (Android WebView). Yig'ish: `android/build.sh`.

## Ishga tushirish (veb)
1. `web/.env.example` ni `web/.env` ga nusxalang va `SPEKO_API_KEY` ni yozing.
2. `cd web && node --env-file=.env server.mjs`
3. http://localhost:3000 ni oching.

## Maxfiylik
`.env` va kalitlar repoga kirmaydi. Android imzolash kaliti (`release.keystore`) ham repoda yo'q, uni alohida saqlang.
