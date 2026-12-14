# Guringlash — iOS

Ikki yo'l bor.

## 1) iPhone'da darrov: veb-ilova (Mac kerak emas)
`docs/` papkasi GitHub Pages orqali joylanadi (Settings → Pages → Branch: main, Folder: /docs).
Manzil ochilgach, iPhone'da **Safari**'da oching → Ulashish → **Bosh ekranga qo'shish**.
Ilova belgisi, to'liq ekran va mikrofon ishlaydi. Cheklov: Safari veb-ilovalarda telefon bildirishnomasi (push) yo'q,
ilova ichidagi qo'ng'iroq (bell) esa ishlaydi.

## 2) Haqiqiy iOS ilova (Mac + Xcode kerak)
1. Mac'da: `brew install xcodegen`
2. `cd ios && xcodegen` — `Guringlash.xcodeproj` hosil bo'ladi.
3. Xcode'da oching, Signing & Capabilities'da o'z Team'ingizni tanlang (bepul Apple ID ham bo'ladi, qurilmada 7 kun ishlaydi).
4. Telefonni ulab Run bosing.
TestFlight / App Store uchun pullik Apple Developer akkaunti kerak.

`ios/www/index.html` — Android APK ichidagi sahifaning o'zi (Speko kaliti serverda, Telegram orqali kirish).
Native qismi: WKWebView, mikrofon ruxsati, t.me havolalarini Telegram'da ochish, kirmagan kunlar uchun 19:00 eslatmalari.

Eslatma: bu loyiha Linux'da yig'ilgani uchun Xcode'da kompilyatsiya qilib ko'rilmagan.
