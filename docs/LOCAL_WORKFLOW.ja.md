# PuyoRaceLab ローカル制作マニュアル

## はじめに

このマニュアルでは、Macや別のパソコンにアプリを用意し、レース動画を作る手順を説明します。動画は使っているパソコン上で作成されます。クラウド上では作成しません。

**現在できること**

- ブラウザでコースを作成し、レースを再生・録画する。
- コマンドで５〜８分の横長本編と、１レース分の縦長ショートをMP4として作成する。
- タイトルや説明文の案をテキストファイルとして作成する。
- 手動で各サービスに動画をアップロードし、対応するサービスの画面で公開予約する。

**まだできないこと**

- YouTube・Instagram・TikTok・Threadsへの自動ログイン、自動アップロード、投稿予約。
- 毎日決まった時刻に動画作成や投稿を開始する機能。
- ブラウザで変更したコース設定を、コマンドでの動画生成にそのまま反映する機能。コマンドでは下記のカテゴリーとレーサー数を指定できます。

`manifest.json` 内の18時は公開希望時刻の記録です。予約が作成されたことを意味しません。自動投稿が未実装のため、Macを閉じても18時に投稿される状態ではありません。

## 1. 必要なもの

- インターネット接続。初回のソフトとライブラリの取得に使います。
- [Git](https://git-scm.com/downloads)。GitHubからプロジェクトを取得するために使います。
- [Node.js 24 LTS](https://nodejs.org/en/download)。Node.jsとnpmを使います。
- [FFmpegとffprobe](https://ffmpeg.org/download.html)。動画作成用です。FFmpegに `libx264` と `aac` のエンコーダーが必要です。
- Chromeなどのブラウザ。レースを画面上で操作する場合に使います。
- 動画と一時ファイルを保存するための十分な空き容量。長い動画ほど処理時間と空き容量が必要です。

この手順はMacで確認しました。WindowsとLinuxは対応を意図していますが、実機では未検証です。環境によってフォントや画像の見え方が異なる場合があります。

### Macへのインストール

Node.jsは[公式ダウンロードページ](https://nodejs.org/en/download)から24系のLTS版を選んでインストールできます。すでに `nvm` を使っている場合は、プロジェクト内で次を実行すると24系を選べます。24系が未インストールなら、先に `nvm install 24` を実行してください。

```bash
nvm use
```

`nvm` が見つからず、通常の `~/.nvm` にインストール済みの場合は、先に `source "$HOME/.nvm/nvm.sh"` を実行してから `nvm use` を実行します。

Homebrewがある場合、FFmpegは次でインストールできます。

```bash
brew install ffmpeg
```

Homebrewがない場合は[公式サイト](https://brew.sh/)の案内を確認してください。パスワードはMacのインストール画面以外やチャットに入力しないでください。

### Windowsへのインストール

GitとNode.js 24 LTSをそれぞれの公式サイトからインストールします。FFmpegは[公式ダウンロードページ](https://ffmpeg.org/download.html)に掲載されたWindows用ビルドを入手し、`ffmpeg.exe` と `ffprobe.exe` のあるフォルダを `PATH` に追加してください。

インストール後、PowerShellをいったん閉じて開き直します。PowerShellでnpmの実行がポリシーにより拒否される場合は、以下の `npm` コマンドを `npm.cmd` に置き換えてください。

### Linuxについて

Node.js 24 LTSと、`libx264`・`aac`・`ffprobe` を含むFFmpegをインストールしてください。具体的なインストール方法はLinuxの種類によって異なります。

## 2. GitHubから取得する

ターミナル、またはWindowsのPowerShellで、プロジェクトを置きたいフォルダへ移動してから実行します。

```bash
git clone https://github.com/dicek-eth/shikaku_race.git
cd shikaku_race
```

このMacのように、すでにプロジェクトを持っている場合は再度 `git clone` する必要はありません。既存のプロジェクトフォルダに移動してください。`nvm` でNode.jsを管理している場合は、プロジェクトフォルダで `nvm use` を実行します。

次にライブラリを用意し、必要なソフトを確認します。

```bash
npm --prefix automation ci
npm --prefix automation run check
```

最後に `Environment ready for local video generation.` と表示されれば、環境の確認は完了です。すでに `automation/node_modules` がある場合、`npm ci` はそのフォルダを入れ直します。

## 3. アプリをローカルで開く

プロジェクトフォルダで実行します。

```bash
node scripts/serve-local.cjs
```

ブラウザで <http://127.0.0.1:4173/> を開きます。ターミナルは開いたままにしてください。終了するときは、そのターミナルで `Ctrl+C` を押します。

この画面は自分のパソコン内で動作します。公開中の <https://shikaku-race.vercel.app/> の設定や他の人の画面は変更されません。ローカル起動にはPythonは不要です。

## 4. 本編とショートを作る

別のターミナルを開き、同じプロジェクトフォルダへ移動します。`nvm` を使っている場合は、そのターミナルでも `nvm use` を実行します。

まず、動画を作らずに候補を確認できます。

```bash
node automation/episodes.cjs --category countries --racers 4 --plan-only
```

次のコマンドで、横長本編と縦長ショートを作成します。出力先は、まだ存在しないフォルダ名を指定してください。

```bash
node automation/episodes.cjs --category countries --racers 4 --output-dir automation/output/episode-01
```

同じコマンドを繰り返す場合は、`episode-02` のように別のフォルダ名に変更します。既存フォルダは上書きしません。動画生成には時間がかかります。完了までパソコンをスリープさせず、ターミナルを閉じないでください。Macでは、コマンドの先頭に `caffeinate -i` を付けるとアイドル時のスリープを防げます。ただし、ふたを閉じるなどのスリープまでは防げません。

出力フォルダには以下が作られます。

| ファイル | 内容 |
| --- | --- |
| `youtube-main.mp4` | 横長、本編５〜８分 |
| `youtube-short.mp4` | 縦長、１レースと結果表示。最大３分 |
| `youtube-main.txt` | 本編用のタイトル・説明文の案 |
| `youtube-short.txt` | ショート用のタイトル・説明文の案 |
| `social-caption.txt` | SNS用の文章案 |
| `manifest.json` | レース結果、生成条件、公開希望時刻などの記録 |

作成したMP4はGitHubにはアップロードされず、このパソコンに保存されます。別のパソコンでは再生成するか、自分で動画ファイルをコピーしてください。

### カテゴリーと人数

`--category` は以下から選べます。

- `countries`: 国
- `prefectures`: 日本の都道府県
- `municipalities`: 日本の自治体
- `sports`: スポーツ
- `colors`: 色

`--racers` は `2` から `6` を指定できます。例として、都道府県の６人レースは次のように作成します。

```bash
node automation/episodes.cjs --category prefectures --racers 6 --output-dir automation/output/prefectures-01
```

日付は省略すると日本時間の当日が使われ、同じ日付・同じ設定では同じ候補を再現します。別の日付を使う場合は `--date 2026-12-03` のように指定します。３分以内に勝者が決まる候補を選び、本編を５〜８分にします。十分な候補が見つからない場合はエラーとなり、動画を投稿することはありません。

### 音色と音階

標準は、柔らかい音色の `softChime` と、レーサーごとに異なる音を同じ和音にそろえる `harmony` です。同時に壁に当たっても、音程がぶつかりにくくなります。作成済みの動画は変更されません。

`--sound` と `--music` で音を変更できます。次の例は以前のシンセサイザー音と音階を選ぶ場合です。

```bash
node automation/episodes.cjs --category countries --racers 4 --sound synth --music pentatonic --output-dir automation/output/synth-01
```

`--sound` には `softChime`、`classic`、`glass`、`arcade`、`rubber`、`synth`、`marimba`、`dream`、`musicBox`、`harp` を指定できます。`--music` は `harmony`、`off`、`pentatonic`、`major`、`chord` から選べます。`harmony` 以外の音階や音色では、音が重なると響きが変わる場合があります。

ブラウザ版では「Collision sound」と「Music pattern」から同じ設定を選べます。ローカル動画を作る場合、ブラウザ上の選択は自動では反映されないため、コマンドで指定してください。

## 5. 動画を確認して手動で投稿する

両方のMP4を再生し、最初から最後まで映像があること、音が鳴ること、結果表示があることを確認してください。必要に応じて `youtube-main.txt`、`youtube-short.txt`、`social-caption.txt` の文章を編集します。ファイル内にある素材のクレジットは残してください。

YouTubeでは [YouTube Studio](https://studio.youtube.com/) にログインし、本編とショートをそれぞれアップロードします。タイトル・説明文・対象視聴者などを確認し、公開方法で日時とタイムゾーンを選びます。日本時間18時の予約手順は[YouTube公式ヘルプ](https://support.google.com/youtube/answer/1270709?hl=ja)も参照してください。

Instagram、TikTok、Threadsへの投稿は、各アカウントを作成後、それぞれの画面または対応する投稿サービスから行ってください。利用できる予約機能はアカウントやサービスによって異なります。いずれも本プログラムからの自動投稿はまだ実装されていません。

## 6. 更新と困ったとき

GitHubの最新版に更新する場合は、まず自分の未保存・未コミットの変更がないことを確認してから、プロジェクトフォルダで実行します。

```bash
git pull --ff-only
npm --prefix automation ci
```

自分の変更があり、更新で競合しそうな場合は、変更を消さずに確認してください。

`node`、`npm`、`ffmpeg` または `ffprobe` が見つからない場合は、インストールと `PATH` を確認し、ターミナルを開き直します。`libx264 encoder: MISSING` の場合は、該当エンコーダーを含むFFmpegが必要です。`Output directory already exists` の場合は、別の出力先を指定します。環境の確認には `npm --prefix automation run check` を再実行してください。

動画・音声・アカウントの認証情報はGitHubへコミットしないでください。認証情報をチャットにも貼り付けないでください。
