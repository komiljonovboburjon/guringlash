import Foundation
import UserNotifications

/// Android versiyasi bilan bir xil mantiq: ilovaga kirmagan kunlarga 19:00 da eslatma.
/// Ilova ochilganda barcha eslatmalar bekor qilinib, ertangi kundan boshlab 7 kunga qayta rejalanadi.
enum Notifier {
    static let d1 = [
        "Bugun hali gaplashmadik 🔥 5 daqiqa yetadi!",
        "Streakingiz xavfda! Bugun bitta dars qiling.",
        "Eshikni taqillatasizmi? Samsam kutyapti 🚪",
        "Kecha ajoyib edi, bugun ham davom etamizmi?"]
    static let d2 = [
        "Sizni sog'indim 🥺 Qaytib kelmaysizmi?",
        "Til yodingizdan chiqib ketmasin! 5 daqiqa gaplashamiz.",
        "2 kundan beri ko'rinmadingiz. Samsam xafa bo'lmoqda..."]
    static let d3 = [
        "Samsam eshik oldida kutib o'tiribdi... Kirasizmi? 🚪",
        "Qalpoqim va mo'ylovim sizsiz zerikdi. Keling!",
        "Bugun qaytsangiz, yangi so'zlarni birga o'rganamiz."]

    static func requestPermissionOnce() {
        let ud = UserDefaults.standard
        guard !ud.bool(forKey: "asked_notif") else { return }
        ud.set(true, forKey: "asked_notif")
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge]) { _, _ in }
    }

    static func reschedule() {
        let center = UNUserNotificationCenter.current()
        center.removeAllPendingNotificationRequests()
        let ud = UserDefaults.standard
        let on = ud.object(forKey: "notify_on") == nil ? true : ud.bool(forKey: "notify_on")
        guard on else { return }

        let cal = Calendar.current
        for day in 1...7 {
            guard let date = cal.date(byAdding: .day, value: day, to: Date()) else { continue }
            var c = cal.dateComponents([.year, .month, .day], from: date)
            c.hour = 19; c.minute = 0
            let pool = day >= 3 ? d3 : (day == 2 ? d2 : d1)
            let content = UNMutableNotificationContent()
            content.title = "Samsam"
            content.body = pool.randomElement() ?? d1[0]
            content.sound = .default
            let trigger = UNCalendarNotificationTrigger(dateMatching: c, repeats: false)
            center.add(UNNotificationRequest(identifier: "nudge-\(day)", content: content, trigger: trigger))
        }
    }
}
