/* =========================================================
   ことばの栞 — 精読アーカイブ (Japanese Reading & Word Collector)
   - Paste & archive Japanese passages into named folders
   - Audio reading with moving highlight frame + Prev/Play/Pause/Next + Voice Switcher
   - Clickable Japanese words with 5-click color cycle (Green->Blue->Orange->Red->Normal)
     & bottom-right lookup count badge
   - Japanese-to-Japanese definitions (Wiktionary/Wikipedia JP) + 16-scene classification
     + separate category for words outside the 4,000+ JLPT corpus
   ========================================================= */

(function () {
  const STORE_KEY = "kotoba_reader_store_v1";
  const LEVELS = ["N5", "N4", "N3", "N2"];
  const COLOR_INFO = {
    1: { name: "緑（1回目）", cls: "c1" },
    2: { name: "青（2回目）", cls: "c2" },
    3: { name: "橙（3回目）", cls: "c3" },
    4: { name: "赤（4回目・重点）", cls: "c4" },
    0: { name: "通常（5回目・復原）", cls: "c0" },
  };

  // Keyword heuristics to classify non-4000 online-searched words into the 16 国語辞典 scenes
  const SCENE_KEYWORDS = [
    { id: "s01", re: /家族|親子|夫婦|友達|友人|恋人|結婚|挨拶|人間関係|呼び方|敬称|交際/ },
    { id: "s02", re: /日常|生活|家事|掃除|洗濯|習慣|日課|起床|就寝|毎日/ },
    { id: "s03", re: /時間|時刻|曜日|年月|季節の区分|数量|数え方|世紀|期間|単位/ },
    { id: "s04", re: /住居|住宅|家屋|部屋|建築|家具|引っ越し|賃貸|玄関|屋根|電気設備/ },
    { id: "s05", re: /料理|食物|食品|飲食|食事|飲み物|果物|野菜|調味料|味覚|レストラン|菓子|麺|米/ },
    { id: "s06", re: /買い物|商業|店|価格|貨幣|銀行|金融|支払い|税金|商品|購入|贈答/ },
    { id: "s07", re: /交通|鉄道|電車|新幹線|バス|道路|運転|自動車|駅|空港|都市|都道府県|地理|地名|自治体/ },
    { id: "s08", re: /学校|大学|教育|学問|研究|勉強|試験|言語|文法|文字|漢字|授業|論文/ },
    { id: "s09", re: /仕事|職業|会社|企業|ビジネス|就職|経営|産業|経済|コンピュータ|パソコン|IT|情報技術/ },
    { id: "s10", re: /スポーツ|競技|音楽|映画|演劇|文学|芸術|読書|趣味|娯楽|衣服|ファッション|着物|装い/ },
    { id: "s11", re: /旅行|観光|名所|宿泊|ホテル|旅館|休日|レジャー|外出|世界遺産/ },
    { id: "s12", re: /身体|人体|器官|健康|医療|病気|疾患|症状|薬|病院|治療|美容|栄養|筋肉|血液/ },
    { id: "s13", re: /自然|天気|気象|気候|台風|地震|災害|植物|動物|昆虫|鳥|魚|海|山|川|宇宙|星/ },
    { id: "s14", re: /社会|政治|法律|政府|選挙|国際|外交|ニュース|報道|事件|事故|犯罪|環境|戦争|平和/ },
    { id: "s15", re: /感情|心理|気持ち|性格|人柄|気分|喜び|悲しみ|怒り|不安|愛|心/ },
    { id: "s16", re: /様子|状態|程度|副詞|接続|慣用|比喩|印象|表現|模様|形|色/ },
  ];

  const DEFAULT_DATA = {
    folders: [
      { id: "f-news", name: "ニュース・時事", open: true },
      { id: "f-daily", name: "日常・エッセイ", open: true },
    ],
    passages: [
      {
        id: "p-sample-1",
        folderId: "f-daily",
        title: "週末の京都旅行と小さな発見",
        createdAt: "2026-11-28",
        body: "先週末、久しぶりに新幹線に乗って京都へ旅行に行きました。\n春の京都は観光客が多く、駅前はとてもにぎやかでした。名所の神社を巡りながら、伝統的な和食と抹茶のデザートを味わいました。\n途中で道に迷ってしまいましたが、親切な地元の人が笑顔で案内してくれました。旅先での思いがけない出会いは、本当にありがたい経験だとつくづく感じます。",
      },
      {
        id: "p-sample-2",
        folderId: "f-news",
        title: "キャッシュレス決済と現代の暮らし",
        createdAt: "2026-11-28",
        body: "最近、日本の都市部を中心にキャッシュレス決済が急速に普及しています。\nコンビニやスーパーでの買い物だけでなく、公共料金の支払いにもスマートフォンを活用する人が増えました。\n一方で、個人情報の管理やセキュリティ対策の重要性も高まっており、社会全体で安全なシステムを築く取り組みが続いています。",
      },
    ],
    // archivedWords[key] = { key, word, reading, level, inCore, sceneId, sceneTitle, jpDef, jpSource, example, clickCount, colorStage, updatedAt }
    archivedWords: {},
  };

  function loadStore() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.folders) && Array.isArray(parsed.passages)) {
          return {
            folders: parsed.folders,
            passages: parsed.passages,
            archivedWords: parsed.archivedWords || {},
          };
        }
      }
    } catch (_) {}
    return JSON.parse(JSON.stringify(DEFAULT_DATA));
  }

  const store = loadStore();
  function saveStore() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(store));
    } catch (_) {}
  }

  // ================= Core 4,000+ Dictionary Lookup Index =================
  const coreExactMap = new Map();
  const coreKanaMap = new Map();
  let maxCoreLen = 1;

  function cleanCoreHeadword(w) {
    return String(w || "")
      .replace(/〈.*?〉/g, "")
      .replace(/（.*?）|\(.*?\)/g, "")
      .replace(/[［］\[\]～〜~。、！？\s　]/g, "")
      .trim();
  }

  function buildCoreLookup() {
    const dict = window.KOTOBA_DICT;
    if (!dict || !Array.isArray(dict.allDictWords)) return;
    // Already ordered N5 -> N4 -> N3 -> N2, so first entry wins (easiest level)
    for (const item of dict.allDictWords) {
      const cw = cleanCoreHeadword(item.word);
      if (cw && !coreExactMap.has(cw)) {
        coreExactMap.set(cw, item);
        if (cw.length > maxCoreLen && cw.length <= 10) maxCoreLen = cw.length;
      }
      // Also strip trailing な for na-adjectives (e.g., 親切な -> 親切, 便利な -> 便利)
      if (cw.endsWith("な") && cw.length >= 2) {
        const stem = cw.slice(0, -1);
        if (!coreExactMap.has(stem)) coreExactMap.set(stem, item);
      }
      const ck = cleanCoreHeadword(item.kana);
      if (ck && !coreKanaMap.has(ck)) {
        coreKanaMap.set(ck, item);
      }
    }
  }

  // Match surface token (including basic Japanese verb/adjective conjugations) against 4,000+ corpus
  function lookupInCore(surface) {
    const s = surface.trim();
    if (!s) return null;
    if (coreExactMap.has(s)) return coreExactMap.get(s);
    if (coreKanaMap.has(s)) return coreKanaMap.get(s);

    // Try stripping common verb/adjective endings to find dictionary form
    const candidates = [];
    // masu/mashita/te/ta/nai stems
    const stemSuffixes = [
      ["ました", ["る", "う", "く", "す", "つ", "ぬ", "ぶ", "む"]],
      ["ません", ["る", "う", "く", "す", "つ", "ぬ", "ぶ", "む"]],
      ["ます", ["る", "う", "く", "す", "つ", "ぬ", "ぶ", "む"]],
      ["ている", ["る", "う", "く", "す", "つ", "む"]],
      ["ていた", ["る", "う", "く", "す", "つ", "む"]],
      ["て", ["る", "う", "つ"]],
      ["た", ["る", "う", "つ"]],
      ["った", ["る", "う", "つ"]],
      ["って", ["る", "う", "つ"]],
      ["いた", ["く"]],
      ["いて", ["く"]],
      ["いだ", ["ぐ"]],
      ["いで", ["ぐ"]],
      ["んだ", ["む", "ぶ", "ぬ"]],
      ["んで", ["む", "ぶ", "ぬ"]],
      ["した", ["す", "する"]],
      ["して", ["す", "する"]],
      ["ない", ["る", "う", "く", "す", "つ", "む"]],
      ["かった", ["い"]],
      ["く", ["い"]],
      ["くて", ["い"]],
      ["さ", ["い"]],
      ["に", ["な", ""]],
    ];

    for (const [suf, repls] of stemSuffixes) {
      if (s.length > suf.length && s.endsWith(suf)) {
        const base = s.slice(0, -suf.length);
        // i-dan -> u-dan mapping for godan masu stems (e.g. 行き -> 行く, 飲み -> 飲む)
        const iToU = { い: "う", き: "く", ぎ: "ぐ", し: "す", ち: "つ", に: "ぬ", び: "ぶ", み: "む", り: "る" };
        const lastChar = base.slice(-1);
        if (iToU[lastChar]) {
          candidates.push(base.slice(0, -1) + iToU[lastChar]);
        }
        for (const r of repls) candidates.push(base + r);
        candidates.push(base);
      }
    }

    for (const c of candidates) {
      if (coreExactMap.has(c)) return coreExactMap.get(c);
    }
    return null;
  }

  function inferSceneFromJpText(text) {
    const t = String(text || "");
    for (const rule of SCENE_KEYWORDS) {
      if (rule.re.test(t)) return rule.id;
    }
    return "s16";
  }

  // ================= Tokenization & Sentence Splitting =================
  const jaSegmenter =
    typeof Intl !== "undefined" && typeof Intl.Segmenter === "function"
      ? new Intl.Segmenter("ja", { granularity: "word" })
      : null;

  function splitIntoSentences(body) {
    const rawLines = String(body || "").split(/\r?\n/);
    const segments = [];
    for (const line of rawLines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      // Split by Japanese sentence-ending punctuation while keeping the punctuation attached
      const parts = trimmed.match(/[^。！？!?]+[。！？!?]?/g) || [trimmed];
      for (const p of parts) {
        const s = p.trim();
        if (s) segments.push(s);
      }
    }
    return segments;
  }

  function isClickableJapaneseWord(str) {
    if (!str) return false;
    // Must contain at least one Kanji, Hiragana, or Katakana
    if (!/[\u3040-\u30FF\u4E00-\u9FFF々]/.test(str)) return false;
    // Skip pure punctuation
    if (/^[。、，．・！？「」『』（）\(\)\[\]［］【】…―ー\s]+$/.test(str)) return false;
    return true;
  }

  function tokenizeSentence(sentence) {
    const tokens = [];
    let i = 0;
    const len = sentence.length;

    // Hybrid: greedy longest-match against 4,000+ corpus (for multi-char words >= 2 chars),
    // falling back to Intl.Segmenter('ja') for everything else
    while (i < len) {
      let matched = null;
      const maxTry = Math.min(maxCoreLen, len - i);
      for (let L = maxTry; L >= 2; L--) {
        const sub = sentence.slice(i, i + L);
        if (coreExactMap.has(sub)) {
          matched = sub;
          break;
        }
      }
      if (matched) {
        tokens.push({ text: matched, clickable: true });
        i += matched.length;
        continue;
      }

      // Take a non-matched chunk until next possible dictionary match or end, and segment with Intl.Segmenter
      let j = i + 1;
      while (j < len) {
        let foundAhead = false;
        const aheadMax = Math.min(maxCoreLen, len - j);
        for (let L = aheadMax; L >= 2; L--) {
          if (coreExactMap.has(sentence.slice(j, j + L))) {
            foundAhead = true;
            break;
          }
        }
        if (foundAhead) break;
        j++;
      }

      const chunk = sentence.slice(i, j);
      if (jaSegmenter) {
        for (const seg of jaSegmenter.segment(chunk)) {
          const t = seg.segment;
          tokens.push({ text: t, clickable: seg.isWordLike && isClickableJapaneseWord(t) });
        }
      } else {
        const fallbackParts = chunk.match(/[\u4E00-\u9FFF々]+|[\u30A0-\u30FFー]+|[\u3040-\u309F]+|[^\u3040-\u30FF\u4E00-\u9FFF々]+/g) || [chunk];
        for (const t of fallbackParts) {
          tokens.push({ text: t, clickable: isClickableJapaneseWord(t) });
        }
      }
      i = j;
    }

    return tokens;
  }

  // ================= Online Japanese-to-Japanese Dictionary Lookup =================
  const isLocalHttp =
    typeof window !== "undefined" &&
    (window.location.protocol === "http:" || window.location.protocol === "https:") &&
    (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1");

  const onlineCache = new Map();

  async function fetchJapaneseDictOnline(queryWord) {
    if (onlineCache.has(queryWord)) return onlineCache.get(queryWord);

    let result = { word: queryWord, reading: "", jpDef: "", jlpt: "", source: "" };

    // 1. Prefer same-origin /api/jdict proxy when running on localhost
    if (isLocalHttp) {
      try {
        const r = await fetch(`/api/jdict?word=${encodeURIComponent(queryWord)}`);
        if (r.ok) {
          const data = await r.json();
          result = { ...result, ...data };
          onlineCache.set(queryWord, result);
          return result;
        }
      } catch (_) {}
    }

    // 2. Direct CORS-enabled Japanese Wiktionary fallback (works even via file://)
    try {
      const wUrl = `https://ja.wiktionary.org/w/api.php?action=query&origin=*&prop=extracts&explaintext=1&exchars=700&format=json&redirects=1&titles=${encodeURIComponent(queryWord)}`;
      const r = await fetch(wUrl);
      if (r.ok) {
        const data = await r.json();
        const pages = data && data.query && data.query.pages ? Object.values(data.query.pages) : [];
        if (pages[0] && pages[0].extract) {
          const cleaned = pages[0].extract
            .replace(/^[\s\S]*?==\s*日本語\s*==/, "")
            .split(/\n==[^=]/)[0]
            .split(/\r?\n/)
            .map((l) => l.trim())
            .filter((l) => l.length >= 6 && !l.startsWith("===") && !l.startsWith("(東京式)"))
            .slice(0, 2)
            .join(" ");
          if (cleaned) {
            result.jpDef = cleaned;
            result.source = "Wiktionary日本語版";
          }
        }
      }
    } catch (_) {}

    // 3. Direct Japanese Wikipedia summary fallback
    if (!result.jpDef) {
      try {
        const wikiUrl = `https://ja.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(queryWord)}`;
        const r = await fetch(wikiUrl);
        if (r.ok) {
          const data = await r.json();
          if (data && data.extract) {
            result.jpDef = data.extract.trim();
            result.source = "Wikipedia日本語版";
          }
        }
      } catch (_) {}
    }

    onlineCache.set(queryWord, result);
    return result;
  }

  // ================= Reader State =================
  const rState = {
    activePassageId: store.passages[0] ? store.passages[0].id : null,
    editingPassageId: null,
    segments: [],
    readIndex: 0,
    isReading: false,
    isPaused: false,
    readToken: 0,
    selectedWordKey: null,
    archiveScope: "all", // 'all' | 'core' | 'ext'
    archiveColorFilter: "all", // 'all' | '1' | '2' | '3' | '4' | '0'
  };

  // DOM References
  const dom = {
    readerHeaderStats: document.getElementById("readerHeaderStats"),
    btnOpenNewPassageTop: document.getElementById("btnOpenNewPassageTop"),
    btnAddFolder: document.getElementById("btnAddFolder"),
    btnNewPassage: document.getElementById("btnNewPassage"),
    folderTree: document.getElementById("folderTree"),
    // Composer
    pasteComposer: document.getElementById("pasteComposer"),
    btnCloseComposer: document.getElementById("btnCloseComposer"),
    btnCancelComposer: document.getElementById("btnCancelComposer"),
    btnSavePassage: document.getElementById("btnSavePassage"),
    inputPassageTitle: document.getElementById("inputPassageTitle"),
    selectPassageFolder: document.getElementById("selectPassageFolder"),
    inputNewFolderInline: document.getElementById("inputNewFolderInline"),
    inputPassageBody: document.getElementById("inputPassageBody"),
    // Audio Follow Player
    btnReadPrev: document.getElementById("btnReadPrev"),
    btnReadPlayPause: document.getElementById("btnReadPlayPause"),
    btnReadNext: document.getElementById("btnReadNext"),
    btnReadStop: document.getElementById("btnReadStop"),
    rpProgress: document.getElementById("rpProgress"),
    readerEngineSelect: document.getElementById("readerEngineSelect"),
    readerVoiceSelect: document.getElementById("readerVoiceSelect"),
    readerRateSelect: document.getElementById("readerRateSelect"),
    // Paper
    readerFolderCrumb: document.getElementById("readerFolderCrumb"),
    readerPassageTitle: document.getElementById("readerPassageTitle"),
    btnEditPassage: document.getElementById("btnEditPassage"),
    btnDeletePassage: document.getElementById("btnDeletePassage"),
    readerTextBody: document.getElementById("readerTextBody"),
    // Inspector
    inspectorEmpty: document.getElementById("inspectorEmpty"),
    inspectorContent: document.getElementById("inspectorContent"),
    insWord: document.getElementById("insWord"),
    insKana: document.getElementById("insKana"),
    insBadges: document.getElementById("insBadges"),
    btnInsSpeak: document.getElementById("btnInsSpeak"),
    insSourceTag: document.getElementById("insSourceTag"),
    insJpDef: document.getElementById("insJpDef"),
    insExampleBox: document.getElementById("insExampleBox"),
    insExample: document.getElementById("insExample"),
    insClickStats: document.getElementById("insClickStats"),
    insColorLabel: document.getElementById("insColorLabel"),
    // Archive
    archiveTotalPill: document.getElementById("archiveTotalPill"),
    btnClearArchive: document.getElementById("btnClearArchive"),
    archiveScopeTabs: document.getElementById("archiveScopeTabs"),
    archiveColorFilter: document.getElementById("archiveColorFilter"),
    archiveList: document.getElementById("archiveList"),
    toast: document.getElementById("toast"),
  };

  let toastTimer = null;
  function showToast(msg) {
    if (!dom.toast) return;
    dom.toast.textContent = msg;
    dom.toast.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => dom.toast.classList.add("hidden"), 2400);
  }

  function esc(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // ================= Folder & Passage Rendering =================
  function updateHeaderStats() {
    const pCount = store.passages.length;
    const wCount = Object.keys(store.archivedWords).length;
    dom.readerHeaderStats.textContent = `${pCount} 篇文章 · ${wCount} 个归档词`;
    dom.archiveTotalPill.textContent = wCount;
  }

  function renderFolderTree() {
    updateHeaderStats();
    const html = store.folders
      .map((f) => {
        const items = store.passages.filter((p) => p.folderId === f.id);
        const itemsHtml = items.length
          ? items
              .map(
                (p) => `
              <button class="passage-item ${p.id === rState.activePassageId ? "active" : ""}" data-open-passage="${p.id}">
                <span class="passage-item-title">${esc(p.title)}</span>
                <span class="passage-item-meta">${p.body.length} 字 · ${esc(p.createdAt || "")}</span>
              </button>
            `
              )
              .join("")
          : `<div style="font-size:11.5px;color:var(--ink-3);padding:6px 8px;">（空文件夹）</div>`;

        return `
          <div class="folder-group ${f.open ? "open" : ""}" data-folder-id="${f.id}">
            <div class="folder-head" data-toggle-folder="${f.id}">
              <div class="folder-head-left">
                <span class="chapter-chevron">▶</span>
                <span>📁 ${esc(f.name)}</span>
              </div>
              <div class="folder-head-actions">
                <span class="count-pill">${items.length}</span>
                <button class="folder-icon-btn" data-rename-folder="${f.id}" title="重命名文件夹">✎</button>
                <button class="folder-icon-btn" data-delete-folder="${f.id}" title="删除文件夹">✕</button>
              </div>
            </div>
            <div class="folder-items">${itemsHtml}</div>
          </div>
        `;
      })
      .join("");

    dom.folderTree.innerHTML = html;

    dom.folderTree.querySelectorAll("[data-toggle-folder]").forEach((el) => {
      el.addEventListener("click", (e) => {
        if (e.target.closest("button")) return;
        const f = store.folders.find((x) => x.id === el.dataset.toggleFolder);
        if (f) {
          f.open = !f.open;
          saveStore();
          renderFolderTree();
        }
      });
    });

    dom.folderTree.querySelectorAll("[data-rename-folder]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const f = store.folders.find((x) => x.id === btn.dataset.renameFolder);
        if (!f) return;
        const nextName = window.prompt("请输入新的文件夹名称：", f.name);
        if (nextName && nextName.trim()) {
          f.name = nextName.trim();
          saveStore();
          renderFolderTree();
          renderActivePassage();
        }
      });
    });

    dom.folderTree.querySelectorAll("[data-delete-folder]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (store.folders.length <= 1) {
          showToast("至少保留一个归档文件夹");
          return;
        }
        const fId = btn.dataset.deleteFolder;
        const f = store.folders.find((x) => x.id === fId);
        if (!f) return;
        if (!window.confirm(`确定删除文件夹「${f.name}」吗？里面的文章将移至第一个文件夹。`)) return;
        const fallbackId = store.folders.find((x) => x.id !== fId).id;
        store.passages.forEach((p) => {
          if (p.folderId === fId) p.folderId = fallbackId;
        });
        store.folders = store.folders.filter((x) => x.id !== fId);
        saveStore();
        renderFolderTree();
        renderActivePassage();
      });
    });

    dom.folderTree.querySelectorAll("[data-open-passage]").forEach((btn) => {
      btn.addEventListener("click", () => {
        stopReading();
        rState.activePassageId = btn.dataset.openPassage;
        rState.readIndex = 0;
        dom.pasteComposer.classList.add("hidden");
        renderFolderTree();
        renderActivePassage();
      });
    });
  }

  function populateFolderSelect(selectedId) {
    dom.selectPassageFolder.innerHTML = store.folders
      .map((f) => `<option value="${f.id}" ${f.id === selectedId ? "selected" : ""}>📁 ${esc(f.name)}</option>`)
      .join("");
  }

  function openComposer(editPassage = null) {
    rState.editingPassageId = editPassage ? editPassage.id : null;
    dom.inputPassageTitle.value = editPassage ? editPassage.title : "";
    dom.inputPassageBody.value = editPassage ? editPassage.body : "";
    dom.inputNewFolderInline.value = "";
    populateFolderSelect(editPassage ? editPassage.folderId : store.folders[0]?.id);
    dom.pasteComposer.classList.remove("hidden");
    dom.inputPassageTitle.focus();
  }

  // ================= Render Active Passage & Clickable Words =================
  function renderActivePassage() {
    const p = store.passages.find((x) => x.id === rState.activePassageId);
    if (!p) {
      rState.segments = [];
      dom.readerFolderCrumb.textContent = "📁 未选择文章";
      dom.readerPassageTitle.textContent = "请点击「粘贴日语并归档」添加你的第一段日语文章";
      dom.readerTextBody.innerHTML = `<div class="dict-empty">点击左上或右侧「＋ 粘贴日语并归档」，粘贴日语文本即可开始跟读与点词归类。</div>`;
      dom.rpProgress.textContent = "暂无文章";
      dom.btnEditPassage.disabled = true;
      dom.btnDeletePassage.disabled = true;
      return;
    }

    dom.btnEditPassage.disabled = false;
    dom.btnDeletePassage.disabled = false;
    const folder = store.folders.find((f) => f.id === p.folderId);
    dom.readerFolderCrumb.textContent = `📁 ${folder ? folder.name : "默认文件夹"} · ${p.createdAt || ""}`;
    dom.readerPassageTitle.textContent = p.title;

    rState.segments = splitIntoSentences(p.body);
    if (rState.readIndex >= rState.segments.length) rState.readIndex = 0;
    updatePlayerUI();

    const segsHtml = rState.segments
      .map((segText, idx) => {
        const tokens = tokenizeSentence(segText);
        const tokensHtml = tokens
          .map((tok) => {
            if (!tok.clickable) return esc(tok.text);
            const rec = findArchiveRecordBySurface(tok.text);
            const colorCls = rec ? `tok-c${rec.colorStage}` : "";
            const selCls = rec && rec.key === rState.selectedWordKey ? "tok-selected" : "";
            const countBadge = rec && rec.clickCount >= 2 ? `<sup class="tok-count">${rec.clickCount}</sup>` : "";
            return `<span class="tok-word ${colorCls} ${selCls}" data-tok="${esc(tok.text)}">${esc(tok.text)}${countBadge}</span>`;
          })
          .join("");

        const segCls =
          rState.isReading && rState.readIndex === idx
            ? "is-reading"
            : rState.isPaused && rState.readIndex === idx
            ? "is-paused"
            : "";

        return `
          <div class="read-seg ${segCls}" data-seg-idx="${idx}">
            <button class="seg-jump-btn" data-jump-seg="${idx}" title="从第 ${idx + 1} 句开始朗读">${idx + 1}</button>${tokensHtml}
          </div>
        `;
      })
      .join("");

    dom.readerTextBody.innerHTML = segsHtml;
  }

  function findArchiveRecordBySurface(surface) {
    if (store.archivedWords[surface]) return store.archivedWords[surface];
    const core = lookupInCore(surface);
    if (core) {
      const k = cleanCoreHeadword(core.word);
      if (store.archivedWords[k]) return store.archivedWords[k];
    }
    return null;
  }

  // Refresh token colors & bottom-right counts in place without resetting scroll
  function refreshPassageTokens() {
    dom.readerTextBody.querySelectorAll(".tok-word").forEach((el) => {
      const surface = el.dataset.tok;
      const rec = findArchiveRecordBySurface(surface);
      el.classList.remove("tok-c0", "tok-c1", "tok-c2", "tok-c3", "tok-c4", "tok-selected");
      const oldBadge = el.querySelector(".tok-count");
      if (oldBadge) oldBadge.remove();

      if (rec) {
        el.classList.add(`tok-c${rec.colorStage}`);
        if (rec.key === rState.selectedWordKey) el.classList.add("tok-selected");
        if (rec.clickCount >= 2) {
          const sup = document.createElement("sup");
          sup.className = "tok-count";
          sup.textContent = String(rec.clickCount);
          el.appendChild(sup);
        }
      }
    });
  }

  // ================= Word Click -> 5-Color Cycle + Japanese Def + Archive =================
  async function handleWordClick(surface) {
    const core = lookupInCore(surface);
    const dict = window.KOTOBA_DICT;
    const key = core ? cleanCoreHeadword(core.word) : surface;

    let rec = store.archivedWords[key];
    if (!rec) {
      const sceneId = core ? core.sceneId : "s16";
      const sceneTitle = dict && dict.sceneById[sceneId] ? dict.sceneById[sceneId].title : "様子と表現";
      rec = {
        key,
        word: core ? core.word : surface,
        reading: core ? core.kana : "",
        level: core ? core.level : "収録外",
        inCore: !!core,
        sceneId,
        sceneTitle,
        jpDef: "",
        jpSource: core ? "4,000語辞典＋日本語検索" : "ネット検索中…",
        example: core ? core.example : "",
        clickCount: 0,
        colorStage: 0,
        updatedAt: Date.now(),
      };
      store.archivedWords[key] = rec;
    }

    // Increment lookup counter & 5-click color cycle: 1->Green, 2->Blue, 3->Orange, 4->Red, 5->Normal
    rec.clickCount = (rec.clickCount || 0) + 1;
    rec.colorStage = rec.clickCount % 5;
    rec.updatedAt = Date.now();
    rState.selectedWordKey = key;

    saveStore();
    refreshPassageTokens();
    renderInspector(rec, !rec.jpDef);
    renderArchiveList();
    updateHeaderStats();

    // Speak the clicked word softly if passage isn't currently auto-reading
    if (!rState.isReading) {
      window.JapaneseAudio.speakText(rec.reading || rec.word, "word");
    }

    // Fetch authentic Japanese-to-Japanese explanation if not cached yet
    if (!rec.jpDef) {
      const online = await fetchJapaneseDictOnline(key);
      if (online.reading && !rec.reading) rec.reading = online.reading;
      if (!rec.inCore && online.jlpt) rec.level = online.jlpt;

      if (online.jpDef) {
        rec.jpDef = online.jpDef;
        rec.jpSource = online.source || "日本語辞典";
        if (!rec.inCore) {
          rec.sceneId = inferSceneFromJpText(`${rec.word} ${online.jpDef}`);
          rec.sceneTitle = dict && dict.sceneById[rec.sceneId] ? dict.sceneById[rec.sceneId].title : "様子と表現";
        }
      } else if (core) {
        // Offline / not-found fallback in Japanese
        rec.jpDef = `「${rec.sceneTitle}」の場面で使われる ${rec.level} の言葉。${core.example ? "用例：" + core.example : ""}`;
        rec.jpSource = "場面辞典データ";
      } else {
        rec.jpDef = `「${rec.word}」の日本語説明がネット上で見つかりませんでした（収録外語として個別分類済み）。`;
        rec.jpSource = "収録外語";
      }
      saveStore();
      if (rState.selectedWordKey === key) {
        renderInspector(rec, false);
      }
      renderArchiveList();
    }
  }

  function renderInspector(rec, isLoading) {
    if (!rec) {
      dom.inspectorEmpty.classList.remove("hidden");
      dom.inspectorContent.classList.add("hidden");
      return;
    }
    dom.inspectorEmpty.classList.add("hidden");
    dom.inspectorContent.classList.remove("hidden");

    dom.insWord.textContent = rec.word;
    dom.insKana.textContent = rec.reading || "";

    const lvCls = LEVELS.includes(rec.level) ? `lv-${rec.level}` : rec.level === "N1" ? "lv-N1" : "lv-EXT";
    const coreBadge = rec.inCore
      ? `<span class="scene-pill">📁 ${esc(rec.sceneTitle)}</span>`
      : `<span class="scene-pill">🌐 収録外 · ${esc(rec.sceneTitle)}</span>`;
    dom.insBadges.innerHTML = `<span class="lv-badge ${lvCls}">${esc(rec.level)}</span>${coreBadge}`;

    dom.insSourceTag.textContent = rec.jpSource || "";
    dom.insJpDef.textContent = isLoading ? "日本語の説明を検索中…" : rec.jpDef || "（説明なし）";

    if (rec.example) {
      dom.insExampleBox.classList.remove("hidden");
      dom.insExample.textContent = rec.example;
    } else {
      dom.insExampleBox.classList.add("hidden");
    }

    const cInfo = COLOR_INFO[rec.colorStage] || COLOR_INFO[0];
    dom.insClickStats.textContent = `查看次数：${rec.clickCount} 次`;
    dom.insColorLabel.textContent = cInfo.name;
    dom.insColorLabel.className = `color-pill ${cInfo.cls}`;
  }

  // ================= Render Categorized Word Archive =================
  function renderArchiveList() {
    let items = Object.values(store.archivedWords).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));

    if (rState.archiveScope === "core") items = items.filter((w) => w.inCore);
    else if (rState.archiveScope === "ext") items = items.filter((w) => !w.inCore);

    if (rState.archiveColorFilter !== "all") {
      const targetStage = Number(rState.archiveColorFilter);
      items = items.filter((w) => w.colorStage === targetStage);
    }

    if (items.length === 0) {
      dom.archiveList.innerHTML = `<div style="text-align:center;padding:24px 8px;font-size:12.5px;color:var(--ink-3);">暂无符合条件的归档单词<br/>点击文章中的日语单词即可自动归类</div>`;
      return;
    }

    // Group: separate "収録外・ネット検索語" from the 4,000+ scene groups
    const groups = new Map();
    for (const w of items) {
      const gKey = w.inCore ? `CORE|${w.sceneId}` : `EXT|${w.sceneId}`;
      const gTitle = w.inCore ? `📚 ${w.sceneTitle}` : `🌐 収録外・${w.sceneTitle}`;
      if (!groups.has(gKey)) groups.set(gKey, { title: gTitle, isExt: !w.inCore, list: [] });
      groups.get(gKey).list.push(w);
    }

    // Sort groups: 4,000-core scenes first, then 収録外 groups
    const sortedGroups = [...groups.values()].sort((a, b) => Number(a.isExt) - Number(b.isExt));

    dom.archiveList.innerHTML = sortedGroups
      .map((g) => {
        const rows = g.list
          .map((w) => {
            const lvCls = LEVELS.includes(w.level) ? `lv-${w.level}` : w.level === "N1" ? "lv-N1" : "lv-EXT";
            const cInfo = COLOR_INFO[w.colorStage] || COLOR_INFO[0];
            return `
              <div class="arch-item arch-${cInfo.cls}" data-arch-key="${esc(w.key)}">
                <div class="arch-item-top">
                  <div class="arch-word-wrap">
                    <span class="arch-color-dot ${cInfo.cls}" title="${cInfo.name}"></span>
                    <span class="arch-word" data-arch-inspect="${esc(w.key)}">${esc(w.word)}</span>
                    ${w.reading ? `<span class="arch-kana">${esc(w.reading)}</span>` : ""}
                    <span class="lv-badge ${lvCls}">${esc(w.level)}</span>
                    <span class="arch-count-tag">×${w.clickCount}</span>
                  </div>
                  <div style="display:flex;gap:4px;">
                    <button class="folder-icon-btn" data-arch-speak="${esc(w.key)}" title="朗读">🔊</button>
                    <button class="folder-icon-btn" data-arch-del="${esc(w.key)}" title="移除归档">✕</button>
                  </div>
                </div>
                ${w.jpDef ? `<div class="arch-jpdef">${esc(w.jpDef.slice(0, 95))}${w.jpDef.length > 95 ? "…" : ""}</div>` : ""}
                <div class="arch-meta-row">
                  <span>場面：${esc(w.sceneTitle)}</span>
                  <span>标记：${cInfo.name}</span>
                </div>
              </div>
            `;
          })
          .join("");

        return `
          <div class="arch-group">
            <div class="arch-group-title"><span>${esc(g.title)}</span><span>${g.list.length} 語</span></div>
            ${rows}
          </div>
        `;
      })
      .join("");
  }

  // ================= Audio Following Highlight Box Controller =================
  function updatePlayerUI() {
    const total = rState.segments.length;
    if (total === 0) {
      dom.rpProgress.textContent = "暂无可朗读内容";
      dom.btnReadPlayPause.textContent = "▶ 朗读";
      dom.btnReadPrev.disabled = true;
      dom.btnReadNext.disabled = true;
      dom.btnReadStop.disabled = true;
      return;
    }

    dom.btnReadPrev.disabled = rState.readIndex <= 0;
    dom.btnReadNext.disabled = rState.readIndex >= total - 1;
    dom.btnReadStop.disabled = !rState.isReading && !rState.isPaused;

    if (rState.isReading) {
      dom.btnReadPlayPause.textContent = "⏸ 暂停";
      dom.rpProgress.textContent = `朗读中 · 第 ${rState.readIndex + 1} / ${total} 句`;
    } else if (rState.isPaused) {
      dom.btnReadPlayPause.textContent = "▶ 继续";
      dom.rpProgress.textContent = `已暂停 · 第 ${rState.readIndex + 1} / ${total} 句`;
    } else {
      dom.btnReadPlayPause.textContent = "▶ 朗读";
      dom.rpProgress.textContent = `共 ${total} 句 · 准备就绪`;
    }

    // Move the following highlight box to the active sentence
    dom.readerTextBody.querySelectorAll(".read-seg").forEach((el) => {
      const idx = Number(el.dataset.segIdx);
      el.classList.toggle("is-reading", rState.isReading && idx === rState.readIndex);
      el.classList.toggle("is-paused", rState.isPaused && idx === rState.readIndex);
    });

    if (rState.isReading || rState.isPaused) {
      const activeEl = dom.readerTextBody.querySelector(`.read-seg[data-seg-idx="${rState.readIndex}"]`);
      if (activeEl) activeEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }

  async function playFromSentence(startIdx) {
    if (rState.segments.length === 0) return;
    const idx = Math.max(0, Math.min(startIdx, rState.segments.length - 1));
    const token = ++rState.readToken;
    rState.readIndex = idx;
    rState.isReading = true;
    rState.isPaused = false;
    updatePlayerUI();

    for (let i = idx; i < rState.segments.length; i++) {
      if (token !== rState.readToken) return;
      rState.readIndex = i;
      updatePlayerUI();
      const ok = await window.JapaneseAudio.speakText(rState.segments[i], "sentence");
      if (token !== rState.readToken) return;
      if (!ok) {
        rState.isReading = false;
        rState.isPaused = true;
        updatePlayerUI();
        return;
      }
      // Small natural pause between sentences
      await new Promise((res) => setTimeout(res, 260));
    }

    if (token === rState.readToken) {
      rState.isReading = false;
      rState.isPaused = false;
      rState.readIndex = 0;
      updatePlayerUI();
      showToast("全文朗读完毕");
    }
  }

  function pauseReading() {
    rState.readToken++;
    window.JapaneseAudio.stopAll();
    rState.isReading = false;
    rState.isPaused = true;
    updatePlayerUI();
  }

  function stopReading() {
    rState.readToken++;
    window.JapaneseAudio.stopAll();
    rState.isReading = false;
    rState.isPaused = false;
    rState.readIndex = 0;
    updatePlayerUI();
  }

  // ================= Voice Switcher Sync =================
  function syncVoiceDropdown() {
    const voices = window.JapaneseAudio.getVoices();
    if (voices.length > 0) {
      dom.readerVoiceSelect.innerHTML = voices
        .map((v) => `<option value="${esc(v.voiceURI)}">${esc(v.name)}</option>`)
        .join("");
      dom.readerVoiceSelect.classList.toggle("hidden", dom.readerEngineSelect.value !== "speech");
    } else {
      dom.readerVoiceSelect.classList.add("hidden");
    }
  }

  // ================= Event Bindings =================
  function bindEvents() {
    // Open composer
    dom.btnNewPassage.addEventListener("click", () => openComposer(null));
    dom.btnOpenNewPassageTop.addEventListener("click", () => openComposer(null));
    dom.btnCloseComposer.addEventListener("click", () => dom.pasteComposer.classList.add("hidden"));
    dom.btnCancelComposer.addEventListener("click", () => dom.pasteComposer.classList.add("hidden"));

    dom.btnAddFolder.addEventListener("click", () => {
      const name = window.prompt("请输入新文件夹名称（如：NHK新聞 / 小説 / 会話）：");
      if (!name || !name.trim()) return;
      const f = { id: "f-" + Date.now(), name: name.trim(), open: true };
      store.folders.push(f);
      saveStore();
      renderFolderTree();
      showToast(`已创建文件夹「${f.name}」`);
    });

    dom.btnSavePassage.addEventListener("click", () => {
      const title = dom.inputPassageTitle.value.trim() || "未命名日语文章";
      const body = dom.inputPassageBody.value.trim();
      if (!body) {
        showToast("请先粘贴一段日语内容");
        return;
      }

      let folderId = dom.selectPassageFolder.value;
      const newFolderName = dom.inputNewFolderInline.value.trim();
      if (newFolderName) {
        const nf = { id: "f-" + Date.now(), name: newFolderName, open: true };
        store.folders.push(nf);
        folderId = nf.id;
      }
      if (!folderId && store.folders[0]) folderId = store.folders[0].id;

      const today = new Date().toISOString().slice(0, 10);
      if (rState.editingPassageId) {
        const existing = store.passages.find((x) => x.id === rState.editingPassageId);
        if (existing) {
          existing.title = title;
          existing.body = body;
          existing.folderId = folderId;
        }
        rState.activePassageId = rState.editingPassageId;
      } else {
        const p = { id: "p-" + Date.now(), folderId, title, body, createdAt: today };
        store.passages.unshift(p);
        rState.activePassageId = p.id;
      }

      // Ensure target folder is expanded
      const fObj = store.folders.find((f) => f.id === folderId);
      if (fObj) fObj.open = true;

      saveStore();
      dom.pasteComposer.classList.add("hidden");
      stopReading();
      renderFolderTree();
      renderActivePassage();
      showToast(`已归档至「${fObj ? fObj.name : "文件夹"}」`);
    });

    dom.btnEditPassage.addEventListener("click", () => {
      const p = store.passages.find((x) => x.id === rState.activePassageId);
      if (p) openComposer(p);
    });

    dom.btnDeletePassage.addEventListener("click", () => {
      const p = store.passages.find((x) => x.id === rState.activePassageId);
      if (!p) return;
      if (!window.confirm(`确定删除文章「${p.title}」吗？`)) return;
      stopReading();
      store.passages = store.passages.filter((x) => x.id !== p.id);
      rState.activePassageId = store.passages[0] ? store.passages[0].id : null;
      saveStore();
      renderFolderTree();
      renderActivePassage();
    });

    // Passage clicks: sentence jump OR word click
    dom.readerTextBody.addEventListener("click", (e) => {
      const jumpBtn = e.target.closest("[data-jump-seg]");
      if (jumpBtn) {
        playFromSentence(Number(jumpBtn.dataset.jumpSeg));
        return;
      }
      const tokEl = e.target.closest(".tok-word");
      if (tokEl) {
        handleWordClick(tokEl.dataset.tok);
      }
    });

    // Audio Follow Transport Controls
    dom.btnReadPlayPause.addEventListener("click", () => {
      if (rState.isReading) pauseReading();
      else playFromSentence(rState.readIndex);
    });
    dom.btnReadPrev.addEventListener("click", () => {
      playFromSentence(Math.max(0, rState.readIndex - 1));
    });
    dom.btnReadNext.addEventListener("click", () => {
      playFromSentence(Math.min(rState.segments.length - 1, rState.readIndex + 1));
    });
    dom.btnReadStop.addEventListener("click", stopReading);

    // Voice Switcher Controls
    dom.readerEngineSelect.addEventListener("change", () => {
      const eng = dom.readerEngineSelect.value;
      window.JapaneseAudio.setEngine(eng);
      syncVoiceDropdown();
      showToast(`朗读语音已切换为：${dom.readerEngineSelect.selectedOptions[0].textContent}`);
    });
    dom.readerVoiceSelect.addEventListener("change", () => {
      window.JapaneseAudio.setVoice(dom.readerVoiceSelect.value);
    });
    dom.readerRateSelect.addEventListener("change", () => {
      window.JapaneseAudio.setRate(Number(dom.readerRateSelect.value));
    });

    // Inspector Speak
    dom.btnInsSpeak.addEventListener("click", () => {
      const rec = store.archivedWords[rState.selectedWordKey];
      if (rec) window.JapaneseAudio.speakText(rec.reading || rec.word, "word");
    });

    // Archive filters & actions
    dom.archiveScopeTabs.querySelectorAll("[data-arch-scope]").forEach((btn) => {
      btn.addEventListener("click", () => {
        dom.archiveScopeTabs.querySelectorAll("[data-arch-scope]").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        rState.archiveScope = btn.dataset.archScope;
        renderArchiveList();
      });
    });

    dom.archiveColorFilter.querySelectorAll("[data-cfilter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        dom.archiveColorFilter.querySelectorAll("[data-cfilter]").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        rState.archiveColorFilter = btn.dataset.cfilter;
        renderArchiveList();
      });
    });

    dom.btnClearArchive.addEventListener("click", () => {
      if (Object.keys(store.archivedWords).length === 0) return;
      if (!window.confirm("确定清空所有已归档的点击单词吗？")) return;
      store.archivedWords = {};
      rState.selectedWordKey = null;
      saveStore();
      refreshPassageTokens();
      renderInspector(null, false);
      renderArchiveList();
      updateHeaderStats();
    });

    dom.archiveList.addEventListener("click", (e) => {
      const sp = e.target.closest("[data-arch-speak]");
      if (sp) {
        const rec = store.archivedWords[sp.dataset.archSpeak];
        if (rec) window.JapaneseAudio.speakText(rec.reading || rec.word, "word");
        return;
      }
      const del = e.target.closest("[data-arch-del]");
      if (del) {
        const key = del.dataset.archDel;
        delete store.archivedWords[key];
        if (rState.selectedWordKey === key) {
          rState.selectedWordKey = null;
          renderInspector(null, false);
        }
        saveStore();
        refreshPassageTokens();
        renderArchiveList();
        updateHeaderStats();
        return;
      }
      const ins = e.target.closest("[data-arch-inspect]");
      if (ins) {
        const rec = store.archivedWords[ins.dataset.archInspect];
        if (rec) {
          rState.selectedWordKey = rec.key;
          refreshPassageTokens();
          renderInspector(rec, false);
        }
      }
    });

    window.addEventListener("jlpt-voices-ready", syncVoiceDropdown);
    window.addEventListener("kotoba-enter-reader", () => {
      stopReading();
      renderFolderTree();
      renderActivePassage();
      renderArchiveList();
    });
  }

  // ================= Bootstrap =================
  buildCoreLookup();
  bindEvents();
  syncVoiceDropdown();
  renderFolderTree();
  renderActivePassage();
  renderArchiveList();
})();
