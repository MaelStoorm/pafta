// Duyuru kurallarını vakalar.json ile dener: swiftc ios/Shell/DuyuruMetni.swift tests/duyuru/main.swift -o dene && ./dene tests/duyuru/vakalar.json
import Foundation

let veri = try Data(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1]))
let vakalar = try JSONSerialization.jsonObject(with: veri) as! [[String: Any]]
var kaldi = 0
for o in vakalar {
    let d = DuyuruMetni.sec(Data((o["json"] as! String).utf8), telefon: o["telefon"] as! String, dil: o["dil"] as! String,
                            son: o["son"] as! Int, bugun: o["bugun"] as! String, kurulum: o["kurulum"] as! String)
    let cikan = d.map { $0.baslik + "|" + $0.metin } ?? "yok"
    let beklenen = (o["beklenen"] as? [String]).map { $0.joined(separator: "|") } ?? "yok"
    if cikan != beklenen { kaldi += 1 }
    print((cikan == beklenen ? "  ✓ " : "  ✗ ") + (o["ad"] as! String) + (cikan == beklenen ? "" : ": \(cikan) (beklenen \(beklenen))"))
}
print("iPhone duyuru: \(vakalar.count) vaka, \(kaldi) kaldı")
exit(kaldi == 0 ? 0 : 1)
