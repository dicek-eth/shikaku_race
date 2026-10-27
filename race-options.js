export const COURSE_THEMES = {
  original: {
    label: "テラコッタ",
    page: "#f6efe2", stage: "#c8bea8", wall: "#b86230", wallAlt: "#cb7440",
    mortar: "#f6ddc6", path: "#f7f0df", breakWall: "#8d4f2c", movingWall: "#4b82c9"
  },
  ocean: {
    label: "オーシャン",
    page: "#e7f5f2", stage: "#9ccfc8", wall: "#24747a", wallAlt: "#348991",
    mortar: "#b6e5dd", path: "#f6fffc", breakWall: "#d87642", movingWall: "#3974bd"
  },
  candy: {
    label: "キャンディ",
    page: "#fff2df", stage: "#edc7af", wall: "#d67664", wallAlt: "#e79777",
    mortar: "#ffe7cf", path: "#fff9ef", breakWall: "#a65359", movingWall: "#6b85c6"
  },
  forest: {
    label: "フォレスト",
    page: "#edf4e1", stage: "#afc6a2", wall: "#397957", wallAlt: "#539466",
    mortar: "#d8ebc5", path: "#fbf9e8", breakWall: "#a96836", movingWall: "#568cc0"
  },
  twilight: {
    label: "トワイライト",
    page: "#eeeafa", stage: "#bab1d0", wall: "#515d8e", wallAlt: "#6776a5",
    mortar: "#d3d8ef", path: "#fbf8ff", breakWall: "#a45170", movingWall: "#4891ac"
  }
};

const prefectures = [
  "東京都", "大阪府", "北海道", "京都府", "福岡県", "沖縄県",
  "青森県", "岩手県", "宮城県", "秋田県", "山形県", "福島県", "茨城県", "栃木県", "群馬県",
  "埼玉県", "千葉県", "神奈川県", "新潟県", "富山県", "石川県", "福井県", "山梨県", "長野県",
  "岐阜県", "静岡県", "愛知県", "三重県", "滋賀県", "兵庫県", "奈良県", "和歌山県",
  "鳥取県", "島根県", "岡山県", "広島県", "山口県", "徳島県", "香川県", "愛媛県", "高知県",
  "佐賀県", "長崎県", "熊本県", "大分県", "宮崎県", "鹿児島県"
];

const municipalities = [
  "横浜市", "大阪市", "札幌市", "京都市", "福岡市", "那覇市", "仙台市", "千葉市", "さいたま市",
  "川崎市", "相模原市", "新潟市", "静岡市", "浜松市", "名古屋市", "神戸市", "広島市", "熊本市",
  "渋谷区", "新宿区", "世田谷区", "金沢市", "長崎市", "鹿児島市"
];

export const ENTRANT_GROUPS = {
  colors: {
    label: "カラー",
    entries: ["ORANGE", "MINT", "BLUE", "YELLOW", "VIOLET", "PINK"].map((name) => ({ id: name, name }))
  },
  countries: {
    label: "国・地域",
    entries: [
      ["jp", "日本", "🇯🇵"], ["us", "アメリカ", "🇺🇸"], ["fr", "フランス", "🇫🇷"],
      ["br", "ブラジル", "🇧🇷"], ["gb", "イギリス", "🇬🇧"], ["de", "ドイツ", "🇩🇪"],
      ["it", "イタリア", "🇮🇹"], ["es", "スペイン", "🇪🇸"], ["kr", "韓国", "🇰🇷"],
      ["ca", "カナダ", "🇨🇦"], ["au", "オーストラリア", "🇦🇺"], ["in", "インド", "🇮🇳"],
      ["cn", "中国", "🇨🇳"], ["mx", "メキシコ", "🇲🇽"], ["ar", "アルゼンチン", "🇦🇷"]
    ].map(([id, name, icon]) => ({ id, name, icon }))
  },
  prefectures: { label: "都道府県", entries: prefectures.map((name) => ({ id: name, name })) },
  municipalities: { label: "市区町村", entries: municipalities.map((name) => ({ id: name, name })) },
  sports: {
    label: "スポーツ",
    entries: [
      ["football", "サッカー", "⚽"], ["baseball", "野球", "⚾"], ["basketball", "バスケットボール", "🏀"],
      ["tennis", "テニス", "🎾"], ["volleyball", "バレーボール", "🏐"], ["rugby", "ラグビー", "🏉"],
      ["golf", "ゴルフ", "⛳"], ["table-tennis", "卓球", "🏓"], ["badminton", "バドミントン", "🏸"],
      ["swimming", "水泳", "🏊"], ["running", "陸上", "🏃"], ["cycling", "自転車", "🚴"]
    ].map(([id, name, icon]) => ({ id, name, icon }))
  }
};
