// The words of Rikyu Builder's menus (SPECIFICATION.md):
// English, unless Japanese is chosen under Menu language. The English words
// are the keys, so a menu written in English reads the same whichever
// language is chosen until its Japanese is added, and `{name}` in a key is
// filled from the values given. The choice is the app's, kept in the
// browser between visits, not the workbook's.

export type MenuLanguage = 'en' | 'ja';
export const MENU_LANGUAGES: readonly MenuLanguage[] = ['en', 'ja'];
/** Each language named in itself, so it can be found from either. */
export const MENU_LANGUAGE_NAMES: Readonly<Record<MenuLanguage, string>> = { en: 'English', ja: '日本語' };

const LANGUAGE_KEY = 'rikyu-builder.menu-language';

const kept = (): MenuLanguage => {
    try {
        return globalThis.localStorage?.getItem(LANGUAGE_KEY) === 'ja' ? 'ja' : 'en';
    } catch {
        return 'en';
    }
};

let language: MenuLanguage = kept();

export const getMenuLanguage = (): MenuLanguage => language;

/** Speaks `next` from the next menu opened on, and keeps it for the next visit. */
export const setMenuLanguage = (next: MenuLanguage): void => {
    language = next;
    try {
        if (next === 'en') globalThis.localStorage?.removeItem(LANGUAGE_KEY);
        else globalThis.localStorage?.setItem(LANGUAGE_KEY, next);
    } catch {
        // A browser that keeps nothing still speaks the language until the page is left.
    }
};

/**
 * `english` in the menus' language, with each `{key}` filled from `values`.
 * A `context` tells apart one English word meaning two things (Fill, the
 * colour, and Fill, how an image fits), looked up as `context|english`.
 */
export const tr = (english: string, values?: Readonly<Record<string, string | number>>, context?: string): string => {
    const fill = (text: string): string => (values ? text.replace(/\{(\w+)\}/gu, (whole, key: string) => (key in values ? String(values[key]) : whole)) : text);
    if (language === 'en') return fill(english);
    const shown = fill((context !== undefined ? JA[`${context}|${english}`] : undefined) ?? JA[english] ?? english);
    spoken.set(shown, fill(english));
    return shown;
};

/** The English of each label `tr` has given in another language, so what reads the menus' items by their words reads them in any language. */
const spoken = new Map<string, string>();

/**
 * The English words a label `tr` gave stands for (`3 個のシェイプを削除` →
 * `Delete 3 shapes`), or the label itself: for code that tells the menus'
 * items apart by their words, as the panel's tools do.
 */
export const englishOf = (label: string): string => spoken.get(label) ?? label;

/** Whether the Japanese menus have words for `english` (in `context`): for the tests. */
export const hasJapanese = (english: string, context?: string): boolean =>
    (context !== undefined && `${context}|${english}` in JA) || english in JA;

/** The Japanese menus, by their English words. */
const JA: Readonly<Record<string, string>> = {
    // The menus' own names, read by assistive technology.
    Menu: 'メニュー',
    Shape: 'シェイプ',
    Line: '線',
    Ops: '運用',
    Zoom: '表示の大きさ',
    Open: '開く',
    Sheets: 'シート',

    // Style.
    Fill: '塗りつぶし',
    'Fill colour': '塗りつぶしの色',
    'Line colour': '線の色',
    'Line width': '線の太さ',
    'Line style': '線の種類',
    'Text colour': '文字の色',
    'Text size': '文字の大きさ',
    Font: 'フォント',
    'Decimal places': '小数点以下の桁数',
    'Digit grouping': '桁区切り',
    'Text position': '文字の位置',
    None: 'なし',
    'No fill': '塗りなし',
    'No line': '線なし',
    Tone: 'トーン',
    Lines: '線',
    Dots: '網点',
    'Parallel lines': '平行線',
    'Dots, pale to dark': '網点のグラデーション',
    'Focus lines': '集中線',
    'Speed lines': '流線',
    'Density (%)': '濃さ(%)',
    'Density from (%)': '始まりの濃さ(%)',
    'Density to (%)': '終わりの濃さ(%)',
    'Toward (°)': '変わる向き(°)',
    'Pitch (px)': '間隔(px)',
    'Angle (°)': '角度(°)',
    'Centre across (%)': '中心の横(%)',
    'Centre down (%)': '中心の縦(%)',
    'Clear middle (%)': '中央の空き(%)',
    Count: '本数',
    'Unevenness (%)': 'ばらつき(%)',
    Seed: '乱数の種',
    Ink: '点と線の色',
    Ground: '下地',
    White: '白',
    Black: '黒',
    Grey: 'グレー',
    Blue: '青',
    Green: '緑',
    Red: '赤',
    Orange: 'オレンジ',
    'Other…': 'その他の色…',
    Solid: '実線',
    Dashed: '破線',
    Dotted: '点線',
    'Dash-dot': '一点鎖線',
    Small: '小',
    Medium: '中',
    Large: '大',
    Emphasis: '強調',
    'Extra large': '特大',
    Mono: '等幅',
    Sans: 'ゴシック',
    Serif: '明朝',
    Rounded: '丸ゴシック',
    Automatic: '自動',
    '1 place': '1 桁',
    '{n} places': '{n} 桁',
    On: 'オン',
    Off: 'オフ',
    'Top left': '左上',
    'Top centre': '中央上',
    'Top right': '右上',
    'Middle left': '左中央',
    Centre: '中央',
    'Middle right': '右中央',
    'Bottom left': '左下',
    'Bottom centre': '中央下',
    'Bottom right': '右下',

    // Arranging.
    Select: '選択する',
    'Back to the start: nothing is being drawn and nothing is chosen, and a press chooses and moves shapes': '初期状態に戻ります。線は引かれず、何も選ばれていない状態になり、押すとシェイプを選んだり動かしたりできます',
    Draw: '描く',
    'Every drag draws a line, until Select is pressed: back at its start, a line closes into a shape. Shift holds it level, upright or at 45°': '「選択する」を押すまで、ドラッグするたびに線を引きます。始点に戻ると、線が閉じて図形になります。Shift を押している間は、縦、横、45° に固定されます',
    'Place a symbol': 'シンボルを置く',
    'No symbol yet: choose shapes, then Register as symbol… in their menu': 'シンボルはまだありません。図形を選び、メニューの「シンボルに登録…」で作ります',
    'Find by name': '名前でさがす',
    'No symbol has that in its name': 'その字を名前に含むシンボルはありません',
    'Register as symbol…': 'シンボルに登録…',
    'Register as symbol': 'シンボルに登録',
    'The shapes become one symbol, placed here and wherever it is wanted; changed once, it changes everywhere. The base point is what at: gives in a drawing': '選んだ図形を一つのシンボルにし、ここにも、ほかの場所にも置けるようにします。元を直せば、置いた先もすべて変わります。基準点は、Drawing の at: が指す点です',
    Register: '登録',
    'Symbol name': 'シンボルの名前',
    'Base point': '基準点',
    Symbols: 'シンボル',
    'Places {name}': '{name} を置きます',
    'Edit the symbol': 'シンボルを編集',
    'Opens the original: what is changed there changes wherever it is placed': '元の絵を開きます。直すと、置いた先がすべて変わります',
    'Rename…': '名前と基準点…',
    Change: '変更',
    'Its name and base point': '名前と基準点を変えます',
    'Delete…': '削除…',
    'Delete the symbol': 'シンボルを削除',
    'Keep it': '残す',
    '{name} is used nowhere.': '{name} はどこにも使われていません。',
    '{name} is placed in {n} places, which become shapes of their own.': '{name} は {n} か所に置かれています。置いたものは普通の図形に戻ります。',
    '{n} formulas name it, and will draw nothing there.': '{n} 個の式が名前を指していて、そこには何も描かれなくなります。',
    Done: '完了',
    'Stands on the ground': '地面に立つ',
    'It is as large as its foot, its base point, is far from the horizon: moved into the distance, it grows smaller': '足もと(基準点)と水平線の距離に合わせて大きさが変わります。奥へ動かすと小さくなります',
    'Break link': 'リンクを解除',
    'Makes it shapes of its own, in one group, that no longer follow the symbol': 'シンボルとのつながりを切り、普通の図形のグループに戻します',
    'Symbol {name}': 'シンボル {name}',
    'The original of {name}: what is changed here changes wherever it is placed': '{name} の元の絵です。ここで直すと、置いた先がすべて変わります',
    'Back to the sheet': 'シートに戻る',
    'Align shapes': '整列',
    'Left edges': '左揃え',
    Centres: '左右中央揃え',
    'Right edges': '右揃え',
    'Top edges': '上揃え',
    Middles: '上下中央揃え',
    'Bottom edges': '下揃え',
    'Space evenly': '等間隔に配置',
    Across: '左右方向',
    Down: '上下方向',
    Turn: '回転',
    'Turn right 90°': '右に 90° 回転',
    'Turn left 90°': '左に 90° 回転',
    'Turn 180°': '180° 回転',
    'By an angle…': '角度を指定…',
    'Flip left to right': '左右反転',
    'Flip top to bottom': '上下反転',
    'Cut from the back one': '最背面から切り抜く',
    'The shape furthest back has the others cut out of it; they are deleted': '最も背面のシェイプを、ほかのシェイプの形に切り抜きます。ほかのシェイプは削除されます',
    Arrowheads: '矢印',
    'At the start': '始点',
    'At the end': '終点',
    'At both ends': '両端',
    'Put into {name}': '{name} に入れる',
    'Puts the chosen shapes inside {name}: they move with it, are seen only within it, and are written in its language': '選んだシェイプを {name} の中に入れます。{name} と一緒に動き、その中でだけ見え、その言語で書かれます',
    'Take out of {name}': '{name} から出す',
    'Take out': '外に出す',
    'Moves the chosen shapes out of the shape they are inside, onto what that shape lies on': '選んだシェイプを、入っているシェイプから出して、そのシェイプが載っている場所へ移します',
    Group: 'グループ化',
    Ungroup: 'グループ解除',
    Order: '重ね順',
    'Bring to front': '最前面へ',
    'Bring forward': '前面へ',
    'Send backward': '背面へ',
    'Send to back': '最背面へ',
    Outline: '角の数',
    '1 corner': '角 1 個',
    '{n} corners': '角 {n} 個',
    Smoothing: '平滑化',
    Circle: '円',
    Straight: 'まっすぐ',
    'An ellipse is as smooth as a shape can be': '楕円は、これ以上なめらかになりません',
    'From the line as it was drawn to a straight one; the line is kept, so it can always be taken back': '描いたままの線からまっすぐな線まで。元の線は残るので、いつでも戻せます',
    'From the outline as it was drawn to a circle; the outline is kept, so it can always be taken back': '描いたままの形から円まで。元の形は残るので、いつでも戻せます',

    // What a shape does.
    'Conditional style': '条件付き書式',
    'Choose one shape to give it a conditional style': '条件付き書式は、シェイプを 1 つだけ選んで付けます',
    'Show when': '表示する条件',
    'Choose one shape to decide when it is shown': '表示する条件は、シェイプを 1 つだけ選んで決めます',
    Effects: 'エフェクト',
    'Choose one shape to give it effects': 'エフェクトは、シェイプを 1 つだけ選んで付けます',
    Formula: '式',
    'Next value': '次の値',
    'Random seed': '乱数の種',
    'Undo takes back': '元に戻す対象',
    'A person\'s use': '人の操作',
    'Every move': 'すべての動き',
    'Whether undo takes back each move a clock or keys make, or only a person\'s use of an input (a clock\'s run is one step once it stops)': '元に戻すとき、クロックやキーが起こした動きも一つずつ戻すか、入力への人の操作だけを戻すか（クロックの実行は、止まると 1 ステップになります）',
    'Saved value': '保存する値',
    'Its start': '始めの値',
    'As it is': '今の値',
    'Whether the workbook saves the value a clock or keys moved this state on to, or only its start': 'クロックやキーがこの状態を進めた先の値をワークブックに保存するか、始めの値だけを保存するか',
    Moves: '進み方',
    'In its wave': '自分の波で',
    'After the others settle': 'ほかが落ち着いてから',
    'Whether it moves on in its wave, reading the other states as they were, or once every other state of the use has moved, reading what they settled to': '自分の波で、ほかの状態をそれまでの値で読んで進むか、その操作でほかの状態がすべて進んだあとに、落ち着いた値を読んで進むか',
    'Start clock': 'クロックを動かす',
    'Stop clock': 'クロックを止める',
    'Step one tick': '1 ティック進める',
    'Stop the clock first': '先にクロックを止めてください',
    'Moves the clock on by one tick': 'クロックを 1 ティック進めます',
    'Count from 0': '0 から数え直す',
    'Make a Word of this formula…': 'この式を Word にする…',
    Validation: '入力規則',
    'Choose one shape to give it a validation': '入力規則は、シェイプを 1 つだけ選んで付けます',
    Refuse: '拒否',
    Warn: '警告',
    Kind: '種類',
    Value: '値',
    Text: 'テキスト',
    Checkbox: 'チェックボックス',
    Dropdown: 'ドロップダウン',
    Button: 'ボタン',
    Slider: 'スライダー',
    Knob: 'ツマミ',
    'XY pad': 'XY パッド',
    Board: '盤',
    'Checkered board': '市松模様の盤',
    Drawing: '式で描く絵',
    Table: '表',
    State: '状態',
    Clock: 'クロック',
    Keys: 'キー',
    'Serial port': 'シリアルポート',
    'Background image': '背景画像',
    'Choose image…': '画像を選ぶ…',
    'Remove image': '画像を外す',
    'image fit|Stretch': '引き伸ばす',
    'image fit|Fit': '全体を収める',
    'image fit|Fill': '隙間なく覆う',

    // Editing.
    Cut: '切り取り',
    Copy: 'コピー',
    Paste: '貼り付け',
    'Copy exact value': '厳密な値をコピー',
    'Copies the shape\'s value written exactly, every digit, as its language writes it': 'シェイプの値を、その言語の書き方で、すべての桁まで厳密にコピーします',
    'Clear contents': '中身を消去',
    'Empties the shape: its formula or text, a tick, a choice': 'シェイプを空にします（式や文字、チェック、選択）',
    'Fills the canvas with the shape, as a sheet: only the shapes inside it show, and what you make or paste goes into it': 'シェイプをシートのようにキャンバスいっぱいに開きます。中のシェイプだけが見え、作ったものや貼り付けたものはその中に入ります',
    'Turn over': '裏返す',
    'Shows the shape\'s back, as a sheet\'s: its name, which way it stands, its language, Print and Delete': 'シートと同じように、シェイプの裏面（名前、向き、言語、印刷、削除）を表示します',
    'Duplicate shape': 'シェイプを複製',
    'Duplicate {n} shapes': '{n} 個のシェイプを複製',
    'Delete shape': 'シェイプを削除',
    'Delete {n} shapes': '{n} 個のシェイプを削除',
    'Duplicate line': '線を複製',
    'Duplicate {n} lines': '{n} 本の線を複製',
    'Delete line': '線を削除',
    'Delete {n} lines': '{n} 本の線を削除',
    'The List of options is empty': '選択肢のリストが空です',

    // The canvas.
    'Turn {name} over': '{name} を裏返す',
    'Show names': '名前を表示',
    'Shows each shape\'s name outside its top-left corner, printed while shown': '各シェイプの名前を左上の角の外に表示します。表示中は印刷にも出ます',
    'Show grid': '方眼を表示',
    'Show shapes': 'シェイプを表示',
    'The shapes and lines themselves; hidden, on this screen alone, only the grid and the perspectives are left': 'シェイプと線そのもの。隠すと、この画面でだけ、方眼とパースだけが残ります',
    'Show perspective': 'パースを表示',
    'The lines to the shapes\' vanishing points, on screen only, never printed': '各シェイプの消失点へのパース線。画面にだけ出て、印刷されません',
    Perspective: 'パース',
    'Choose one shape to give it vanishing points': '消失点を付けるシェイプを1つ選んでください',
    'Lines to vanishing points, to draw by: on screen only, never printed': '消失点へのパース線を下描きの案内に出します。画面にだけ出て、印刷されません',
    '1 vanishing point': '1点',
    '{n} vanishing points': '{n}点',
    'From two edge lines': '両端の線から',
    '{n} lines': '線 {n} 本',
    '{n} parts': '{n} 等分',
    '{n} squares off': '{n}マス先',
    'Grid paper under the shapes: a dot where shapes snap, a dotted line every 4 squares, a pale line every 8; printed while shown': 'シェイプの下に方眼紙を敷きます。シェイプが吸着する点、4 マスごとの点線、8 マスごとの薄い線。表示中は印刷にも出ます',
    'Bind on the right': '右綴じ',
    'Of two sheets facing each other the first is at the right, as in a book written down the page; printed the same': '縦書きの本のように、見開きの前のシートを右に置きます。印刷は変わりません',
    'Ops mode': '運用モード',
    'The sheets alone on the whole screen, turned as slides or as a book opens, their shapes used and typed into, never moved; Escape ends it': 'シートだけを画面いっぱいに見せます。横置きはスライド、縦置きは見開きでめくり、シェイプは使って入力するだけで、動かしません。Escape で終わります',
    'Dev mode': '開発モード',
    'Shapes are drawn, moved and arranged again': 'シェイプをまた描き、動かし、並べられるようにします',
    'Go to sheet': 'シートへ移動',
    'Menu language': 'メニューの言語',
    Undo: '元に戻す',
    Redo: 'やり直す',

    // The sheet's place and the zoom.
    '1 shape': 'シェイプ 1 個',
    '{n} shapes': 'シェイプ {n} 個',
    '; a clock runs on it': '、クロックが動いています',
    'Whole page': 'ページ全体',
    'The whole page in sight, drawn smaller where the canvas is smaller': 'ページ全体が見えるようにします。キャンバスが小さければ小さく描きます',
    'Fit width': '幅に合わせる',
    'The page as wide as the canvas, its letters larger on a large screen; the canvas scrolls down': 'ページをキャンバスの幅に合わせます。大きな画面では文字も大きくなり、キャンバスは縦にスクロールします',
    'Actual size': '実寸',
    'The page at its own size, 100%': 'ページを実際の大きさ（100%）で表示します',
    'The whole sheet': 'シート全体',
    'Stop clocks on {name}': '{name} のクロックを止める',
    'Stops {names}': '{names} を止めます',
    'Add sheet': 'シートを追加',
    'Turn back over': '表に戻す',

    // The panel: the brush and the paper, and the sections of each.
    Brush: '筆',
    'What the hand does: shapes drawn, chosen and worked on': '指の延長です。シェイプを描き、選び、手を加えます',
    Paper: '紙',
    'The sheets themselves, and what they are drawn on': 'シートそのものです。筆の仕事を受けとめます',
    'Turn over: brush': '裏返す（筆へ）',
    'Turn over: paper': '裏返す（紙へ）',
    Close: '閉じる',
    Canvas: 'キャンバス',
    Projects: 'プロジェクト',
    'By hand': '引く',
    Form: '整える',
    Paint: '塗る',
    Letters: '文字',
    Arrange: '並べる',
    Gather: 'まとめる',
    'Copy and delete': '写す・消す',
    'Bring to life': '命を吹き込む',
    Underlay: '下敷き',
    Pages: 'めくる',
    Use: '見せる・使う',
    History: 'さかのぼる',
    'Put into': '中に入れる',
    'Cut out': '切り抜く',
    Duplicate: '複製',
    Delete: '削除',
    'Turn sheet over': 'シートを裏返す',
    'Choose a shape on the Sheet to work on it here.': 'シートでシェイプを選ぶと、ここで手を加えられます。'
};
