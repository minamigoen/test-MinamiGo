# 県内食事券の位置レイヤー
2026-12-27。公式キャンペーンの登録情報1151件は一切変更せず、別の位置JSONを作成。公式の地図エクスポートには位置座標が無いため以下のオープンデータで照合した。
- 施設参考位置: [徳島県Our Open Data](https://opendata.pref.tokushima.lg.jp/dataset/4615.html) 2023-11-21取得版「食品衛生申請等システム」（厚生労働省） 36000_food_business_all.csv、CC BY。名称または同一電話と住所照合（複数の離れた座標は不採用）。現在の営業・店舗の入口等は未確認。
- 街区・地番代表点: [位置参照情報 国土交通省](https://nlftp.mlit.go.jp/isj/) 令和7年版、徳島県街区 36000-24.0a.zip / 36_2025.csv。代表フラグ、削除フラグ、住居表示実施の街区番号または非実施地域の完全一致地番を照合。編集・加工: MinamiGoテスト版。店舗そのものと混同しない。
- 町丁目代表点: [Geolonia 住所データ](https://github.com/geolonia/japanese-addresses)、国土交通省位置参照情報・日本郵便を元にGeoloniaが作成、CC BY 4.0、2026-12-27取得（旧版、更新終了）。最長の明示的な住所階層だけを照合し、町丁目/小字代表点として扱う。住所不一致・座標が一意でないものは未照合。
- 位置JSONと登録JSONのSHA256を照合する。異なる版であれば全ピンを非表示にして、登録店一覧は残す。住所参考位置を店舗位置として扱わず、地図上のクラスターと件数を明示。地図検索・券種・市町村の絞り込みは端末内。元データ、既存の美波町地図、本番、美波飯は変更しない。
コマンド: python scripts/match-coupon-coordinates.py data/tokushima-coupons.json <permit.csv> <town.csv> <blocks.csv> data/tokushima-coupon-positions.json
