/* =========================================================
   ことばの栞 — 場面別国語辞典 (Dictionary Mode) & Seal Toggle
   16 Japanese 国語辞典-style scenes, N5 -> N4 -> N3 -> N2 order
   ========================================================= */

(function () {
  const LEVELS = ["N5", "N4", "N3", "N2"];
  const LEVEL_NAMES = { N5: "入門", N4: "基礎", N3: "中級", N2: "上級" };
  const MODE_KEY = "kotoba_site_mode_v1";
  const BATCH_SIZE = 60;

  const SCENES = [
    { id: "s01", no: "01", seal: "人", title: "人と関係", yomi: "ひととかんけい · 人与关系", color: "#A95B55", desc: "家族・友だち・あいさつ・呼び方・恋人など、人とのつながりを表すことば。" },
    { id: "s02", no: "02", seal: "暮", title: "毎日の暮らし", yomi: "まいにちのくらし · 日常生活", color: "#5F8374", desc: "起きる・家事・習慣・日課など、一日の暮らしを表すことば。" },
    { id: "s03", no: "03", seal: "時", title: "時と数", yomi: "ときとかず · 时间与数量", color: "#6C7A96", desc: "時間・曜日・暦・数え方など、時や数量を表すことば。" },
    { id: "s04", no: "04", seal: "住", title: "住まい", yomi: "すまい · 居住", color: "#9A7456", desc: "家・部屋・家具・引っ越し・電気など、住む場所を表すことば。" },
    { id: "s05", no: "05", seal: "食", title: "食べる・飲む", yomi: "たべる・のむ · 饮食", color: "#B98444", desc: "食べ物・飲み物・料理・味など、食事の場面のことば。" },
    { id: "s06", no: "06", seal: "買", title: "買い物とお金", yomi: "かいものとおかね · 购物与金钱", color: "#9B6B7A", desc: "買い物・店・銀行・お金のやり取り・贈り物を表すことば。" },
    { id: "s07", no: "07", seal: "町", title: "町と交通", yomi: "まちとこうつう · 城镇与交通", color: "#4D7B8B", desc: "町並み・道案内・電車・バス・運転・地名などのことば。" },
    { id: "s08", no: "08", seal: "学", title: "学びと学校", yomi: "まなびとがっこう · 学习与学校", color: "#4F6E9A", desc: "学校・大学・勉強・試験・ことばの学びに関する語。" },
    { id: "s09", no: "09", seal: "職", title: "仕事と職場", yomi: "しごととしょくば · 工作与职场", color: "#607185", desc: "就職・会社・業務・パソコン・職業など、働く場面の語。" },
    { id: "s10", no: "10", seal: "趣", title: "趣味と装い", yomi: "しゅみとよそおい · 爱好与穿搭", color: "#B06A78", desc: "スポーツ・音楽・読書・娯楽・ファッションを表すことば。" },
    { id: "s11", no: "11", seal: "旅", title: "旅と休日", yomi: "たびときゅうじつ · 旅行与假日", color: "#5B8778", desc: "旅行・観光・お出かけ・休日の過ごし方に関する語。" },
    { id: "s12", no: "12", seal: "健", title: "体と健康", yomi: "からだとけんこう · 身体与健康", color: "#6C8B5E", desc: "体の部位・体調・症状・病気・病院・美容のことば。" },
    { id: "s13", no: "13", seal: "天", title: "自然と天気", yomi: "しぜんとてんき · 自然与天气", color: "#54859A", desc: "天気・季節・気候・災害・動植物など、自然を表す語。" },
    { id: "s14", no: "14", seal: "社", title: "社会とニュース", yomi: "しゃかいとにゅーす · 社会与新闻", color: "#8C5454", desc: "ニュース・事件・事故・政治・環境・国際社会の語。" },
    { id: "s15", no: "15", seal: "心", title: "心と性格", yomi: "こころとせいかく · 心情与性格", color: "#A36A84", desc: "性格・人柄・うれしい気持ち・悩みなど、心を表すことば。" },
    { id: "s16", no: "16", seal: "表", title: "様子と表現", yomi: "ようすとひょうげん · 状态与表达", color: "#8E7755", desc: "様子・印象・副詞・接続表現・慣用句など、表現を豊かにする語。" },
  ];

  const sceneById = Object.fromEntries(SCENES.map((s) => [s.id, s]));
  const sceneWords = Object.fromEntries(SCENES.map((s) => [s.id, []]));
  const allDictWords = [];
  const wordById = new Map();

  function normalizeKey(word, kana) {
    const cleanW = String(word || "")
      .replace(/〈.*?〉/g, "")
      .replace(/（する）|\(する\)/g, "")
      .replace(/[［］\[\]\s　。]/g, "")
      .trim();
    const cleanK = String(kana || "")
      .replace(/〈.*?〉/g, "")
      .replace(/[［］\[\]\s　。]/g, "")
      .trim();
    return `${cleanW}|${cleanK || cleanW}`;
  }

  function buildDictionaryIndex() {
    const map = window.DICT_SCENE_MAP || {};
    const seenGlobal = new Map();

    // Traverse strictly from N5 -> N4 -> N3 -> N2 so duplicates stay at the easiest level
    for (const lvl of LEVELS) {
      const data = window.JLPT_DATA && window.JLPT_DATA[lvl];
      if (!data || !Array.isArray(data.chapters)) continue;
      for (const ch of data.chapters) {
        for (const sec of ch.sections) {
          const sid = map[sec.id] || "s16";
          for (const w of sec.words) {
            const key = normalizeKey(w.word, w.kana);
            if (seenGlobal.has(key)) {
              const existing = seenGlobal.get(key);
              if (existing.level !== lvl && !existing.alsoIn.includes(lvl)) {
                existing.alsoIn.push(lvl);
              }
              // Enrich example/translation if the easier entry lacked one
              if (!existing.example && w.example) {
                existing.example = w.example;
                existing.translation = w.translation || "";
              }
              continue;
            }
            const entry = {
              id: w.id,
              word: w.word,
              kana: w.kana || "",
              meaning: w.meaning || "",
              example: w.example || "",
              translation: w.translation || "",
              note: w.note || "",
              level: lvl,
              alsoIn: [],
              sceneId: sid,
              sceneTitle: sceneById[sid] ? sceneById[sid].title : "",
              originSection: sec.title,
            };
            seenGlobal.set(key, entry);
            sceneWords[sid].push(entry);
            allDictWords.push(entry);
            wordById.set(entry.id, entry);
          }
        }
      }
    }
  }

  // Dictionary View State
  const state = {
    siteMode: "level", // 'level' | 'dict'
    view: "home", // 'home' | 'scene' | 'search' | 'random'
    currentSceneId: null,
    levelFilter: "all", // 'all' | 'N5' | 'N4' | 'N3' | 'N2'
    sceneFilterQuery: "",
    globalSearchQuery: "",
    randomWords: [],
    renderedList: [],
    renderedCount: 0,
    activeWordId: null,
    activeAudioType: null,
  };

  // DOM
  const dom = {
    modeSeal: document.getElementById("modeSeal"),
    sealChar: document.getElementById("sealChar"),
    brandSub: document.getElementById("brandSub"),
    dictSearchInput: document.getElementById("dictSearchInput"),
    dictHome: document.getElementById("dictHome"),
    dictScene: document.getElementById("dictScene"),
    dictStatChip: document.getElementById("dictStatChip"),
    btnRandom10: document.getElementById("btnRandom10"),
    sceneGrid: document.getElementById("sceneGrid"),
    btnBackScenes: document.getElementById("btnBackScenes"),
    scenePager: document.getElementById("scenePager"),
    btnPrevScene: document.getElementById("btnPrevScene"),
    btnNextScene: document.getElementById("btnNextScene"),
    sceneHero: document.getElementById("sceneHero"),
    sceneSeal: document.getElementById("sceneSeal"),
    sceneNo: document.getElementById("sceneNo"),
    sceneTitle: document.getElementById("sceneTitle"),
    sceneDesc: document.getElementById("sceneDesc"),
    sceneCount: document.getElementById("sceneCount"),
    lvTabs: document.getElementById("lvTabs"),
    sceneFilterInput: document.getElementById("sceneFilterInput"),
    btnScenePlay: document.getElementById("btnScenePlay"),
    dictList: document.getElementById("dictList"),
    dictSentinel: document.getElementById("dictSentinel"),
    dictNowPlaying: document.getElementById("dictNowPlaying"),
    dictNowText: document.getElementById("dictNowText"),
    btnDictStop: document.getElementById("btnDictStop"),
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

  const SPEAKER_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>`;

  // ================= Mode Switcher (Top-Left Seal: 級 -> 辞 -> 読) =================
  function setSiteMode(mode, notify = false) {
    window.JapaneseAudio.stopAll();
    if (mode !== "dict" && mode !== "reader") mode = "level";
    state.siteMode = mode;
    document.body.classList.toggle("mode-dict", mode === "dict");
    document.body.classList.toggle("mode-reader", mode === "reader");

    if (mode === "dict") {
      dom.sealChar.textContent = "辞";
      dom.brandSub.innerHTML = `場面別国語辞典 · ${SCENES.length} の場面　<b>⇄ 点印章切至精读</b>`;
      document.title = "ことばの栞 · 場面で引く日本語の国語辞典";
      renderHome();
    } else if (mode === "reader") {
      dom.sealChar.textContent = "読";
      dom.brandSub.innerHTML = `精読アーカイブ · 朗読＆単語帰類　<b>⇄ 点印章切回级别</b>`;
      document.title = "ことばの栞 · 日本語精読・朗読＆単語帰類";
      window.dispatchEvent(new CustomEvent("kotoba-enter-reader"));
    } else {
      dom.sealChar.textContent = "級";
      dom.brandSub.innerHTML = `級別学習帳 · JLPT N5–N2　<b>⇄ 点印章切换辞典</b>`;
      document.title = "ことばの栞 · JLPT N5–N2 場面日本語";
    }

    try {
      localStorage.setItem(MODE_KEY, state.siteMode);
    } catch (_) {}

    window.scrollTo({ top: 0, behavior: "instant" });
    if (notify) {
      const msgMap = {
        level: "已切换至「級別学習帳」按 N5–N2 等级学习",
        dict: "已切换至「場面別国語辞典」按16大场景查词",
        reader: "已切换至「精読アーカイブ」粘贴日语归档·跟读·点击归类",
      };
      showToast(msgMap[mode]);
    }
  }

  // Expose dictionary corpus & scenes for reader.js
  window.KOTOBA_DICT = {
    SCENES,
    sceneById,
    allDictWords,
    wordById,
    setSiteMode,
  };

  // ================= Render: 16 Scenes Home Grid =================
  function renderHome() {
    state.view = "home";
    state.currentSceneId = null;
    dom.dictHome.classList.remove("hidden");
    dom.dictScene.classList.add("hidden");
    dom.dictStatChip.textContent = `${SCENES.length} の場面 · ${allDictWords.length.toLocaleString()} 語`;

    dom.sceneGrid.innerHTML = SCENES.map((s, idx) => {
      const list = sceneWords[s.id] || [];
      const counts = { N5: 0, N4: 0, N3: 0, N2: 0 };
      for (const w of list) counts[w.level]++;
      const preview = list.slice(0, 3);
      const rest = Math.max(0, list.length - preview.length);
      const bar = LEVELS.filter((l) => counts[l] > 0)
        .map((l) => `<i class="b-${l}" style="flex:${counts[l]}" title="${l}: ${counts[l]}語"></i>`)
        .join("");

      return `
        <a href="#scene-${s.id}" class="scene-card" data-open-scene="${s.id}" style="--sc:${s.color};animation-delay:${Math.min(idx * 25, 320)}ms">
          <div class="scene-card-top">
            <span class="scene-no">${s.no}</span>
            <div class="scene-seal" aria-hidden="true">${s.seal}</div>
          </div>
          <h3 class="scene-title">${esc(s.title)}</h3>
          <div class="scene-yomi">${esc(s.yomi)}</div>
          <p class="scene-desc">${esc(s.desc)}</p>
          <div class="scene-chips">
            ${preview.map((w) => `<span class="chip-word">${esc(w.word)}</span>`).join("")}
            ${rest > 0 ? `<span class="chip-word more">+${rest}</span>` : ""}
          </div>
          <div class="scene-foot">
            <div class="scene-count">${list.length}<small>語</small></div>
            <span class="scene-go">引く <i>→</i></span>
          </div>
          <div class="lv-bar">${bar}</div>
        </a>
      `;
    }).join("");

    dom.sceneGrid.querySelectorAll("[data-open-scene]").forEach((el) => {
      el.addEventListener("click", (e) => {
        e.preventDefault();
        openScene(el.dataset.openScene);
      });
    });
  }

  // ================= Open Scene / Search / Random =================
  function openScene(sceneId) {
    window.JapaneseAudio.stopAll();
    const s = sceneById[sceneId];
    if (!s) return;
    state.view = "scene";
    state.currentSceneId = sceneId;
    state.levelFilter = "all";
    state.sceneFilterQuery = "";
    dom.sceneFilterInput.value = "";

    dom.dictHome.classList.add("hidden");
    dom.dictScene.classList.remove("hidden");
    dom.scenePager.classList.remove("hidden");

    dom.sceneHero.style.setProperty("--sc", s.color);
    dom.sceneSeal.textContent = s.seal;
    dom.sceneNo.textContent = `${s.no} · ${s.yomi}`;
    dom.sceneTitle.textContent = s.title;
    dom.sceneDesc.textContent = s.desc;

    renderDetailEntries();
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function openRandom10() {
    window.JapaneseAudio.stopAll();
    const copy = [...allDictWords];
    const picked = [];
    const n = Math.min(10, copy.length);
    for (let i = 0; i < n; i++) {
      const j = Math.floor(Math.random() * copy.length);
      picked.push(copy.splice(j, 1)[0]);
    }
    // Sort picked words N5 -> N4 -> N3 -> N2
    picked.sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level));

    state.view = "random";
    state.currentSceneId = null;
    state.randomWords = picked;
    state.levelFilter = "all";
    state.sceneFilterQuery = "";
    dom.sceneFilterInput.value = "";

    dom.dictHome.classList.add("hidden");
    dom.dictScene.classList.remove("hidden");
    dom.scenePager.classList.add("hidden");

    dom.sceneHero.style.setProperty("--sc", "var(--shu)");
    dom.sceneSeal.textContent = "抽";
    dom.sceneNo.textContent = "RANDOM · ランダム復習";
    dom.sceneTitle.textContent = "随机复习 10 词";
    dom.sceneDesc.textContent = "全 4,600+ 語からランダムに選んだ 10 語を、N5 から N2 の順に並べています。";

    renderDetailEntries();
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function openGlobalSearch(query) {
    const q = query.trim();
    if (!q) {
      renderHome();
      return;
    }
    window.JapaneseAudio.stopAll();
    state.view = "search";
    state.currentSceneId = null;
    state.globalSearchQuery = q;
    state.levelFilter = "all";
    state.sceneFilterQuery = "";
    dom.sceneFilterInput.value = "";

    dom.dictHome.classList.add("hidden");
    dom.dictScene.classList.remove("hidden");
    dom.scenePager.classList.add("hidden");

    dom.sceneHero.style.setProperty("--sc", "var(--ink)");
    dom.sceneSeal.textContent = "検";
    dom.sceneNo.textContent = "SEARCH · 全場面検索";
    dom.sceneTitle.textContent = `「${q}」の検索結果`;
    dom.sceneDesc.textContent = "16 の場面すべてから一致したことばを、N5 → N4 → N3 → N2 の順に表示しています。";

    renderDetailEntries();
  }

  function getDetailSourceWords() {
    if (state.view === "scene" && state.currentSceneId) {
      return sceneWords[state.currentSceneId] || [];
    }
    if (state.view === "random") {
      return state.randomWords;
    }
    if (state.view === "search") {
      const q = state.globalSearchQuery.toLowerCase();
      return allDictWords.filter(
        (w) =>
          w.word.toLowerCase().includes(q) ||
          w.kana.toLowerCase().includes(q) ||
          w.meaning.toLowerCase().includes(q) ||
          w.example.toLowerCase().includes(q) ||
          w.translation.toLowerCase().includes(q)
      );
    }
    return [];
  }

  function renderDetailEntries() {
    let base = getDetailSourceWords();
    const fq = state.sceneFilterQuery.trim().toLowerCase();
    if (fq) {
      base = base.filter(
        (w) =>
          w.word.toLowerCase().includes(fq) ||
          w.kana.toLowerCase().includes(fq) ||
          w.meaning.toLowerCase().includes(fq) ||
          w.example.toLowerCase().includes(fq) ||
          w.translation.toLowerCase().includes(fq)
      );
    }

    // Level tab counts
    const counts = { all: base.length, N5: 0, N4: 0, N3: 0, N2: 0 };
    for (const w of base) counts[w.level]++;

    dom.sceneCount.textContent = base.length;
    const tabs = [
      { key: "all", label: "すべて", color: "var(--ink)" },
      { key: "N5", label: "N5", color: "var(--n5)" },
      { key: "N4", label: "N4", color: "var(--n4)" },
      { key: "N3", label: "N3", color: "var(--n3)" },
      { key: "N2", label: "N2", color: "var(--n2)" },
    ];
    dom.lvTabs.innerHTML = tabs
      .map(
        (t) =>
          `<button class="lv-tab ${state.levelFilter === t.key ? "active" : ""}" data-lv-tab="${t.key}" style="--tab-c:${t.color}">${t.label} <em>${counts[t.key]}</em></button>`
      )
      .join("");

    dom.lvTabs.querySelectorAll("[data-lv-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.levelFilter = btn.dataset.lvTab;
        renderDetailEntries();
      });
    });

    const filtered = state.levelFilter === "all" ? base : base.filter((w) => w.level === state.levelFilter);
    state.renderedList = filtered;
    state.renderedCount = 0;
    dom.dictList.innerHTML = "";

    if (filtered.length === 0) {
      dom.dictList.innerHTML = `<div class="dict-empty">該当することばが見つかりませんでした。</div>`;
      return;
    }

    appendNextBatch();
  }

  function renderEntryHtml(w, showSceneBadge) {
    const isPlaying = state.activeWordId === w.id;
    const isWordPlaying = isPlaying && state.activeAudioType === "word";
    const isExPlaying = isPlaying && state.activeAudioType === "example";
    const alsoHtml = w.alsoIn.length ? `<span class="entry-also">他: ${w.alsoIn.join("・")}</span>` : "";
    const sceneHtml = showSceneBadge ? `<span class="entry-scene">${esc(w.sceneTitle)}</span>` : "";

    return `
      <article class="dict-entry ${isPlaying ? "is-playing" : ""}" data-dict-word="${w.id}">
        <button class="speak-round ${isWordPlaying ? "playing" : ""}" data-dict-play-word="${w.id}" title="単語を読み上げる" aria-label="単語を読み上げる">
          ${SPEAKER_SVG}
        </button>
        <div class="entry-body">
          <div class="entry-head">
            <span class="entry-word" data-dict-play-word="${w.id}" title="タップして読み上げ">${esc(w.word)}</span>
            ${w.kana ? `<span class="entry-kana">${esc(w.kana)}</span>` : ""}
            <span class="lv-badge lv-${w.level}">${w.level}</span>
            ${alsoHtml}
            ${sceneHtml}
          </div>
          ${
            w.example
              ? `<p class="entry-example">
                  <span class="ex-text" data-dict-play-ex="${w.id}" title="タップして例文を読み上げ">${esc(w.example)}</span>
                  <button class="speak-mini ${isExPlaying ? "playing" : ""}" data-dict-play-ex="${w.id}" title="例文を読み上げる">🔊 例文</button>
                </p>`
              : ""
          }
          <p class="entry-zh">
            中文：<b>${esc(w.meaning)}</b>${w.translation ? ` <span class="zh-ex">／ ${esc(w.translation)}</span>` : ""}
          </p>
        </div>
      </article>
    `;
  }

  function appendNextBatch() {
    const list = state.renderedList;
    if (state.renderedCount >= list.length) return;

    const showDividers = state.levelFilter === "all" && state.view !== "random";
    const showSceneBadge = state.view !== "scene";
    let lastLevel = state.renderedCount > 0 ? list[state.renderedCount - 1].level : null;

    const end = Math.min(state.renderedCount + BATCH_SIZE, list.length);
    const levelCounts = { N5: 0, N4: 0, N3: 0, N2: 0 };
    if (showDividers) {
      for (const item of list) levelCounts[item.level]++;
    }

    let html = "";
    for (let i = state.renderedCount; i < end; i++) {
      const w = list[i];
      if (showDividers && w.level !== lastLevel) {
        html += `<div class="lv-divider"><span class="lv-badge lv-${w.level}">${w.level}</span> ${LEVEL_NAMES[w.level]} <em>${levelCounts[w.level]} 語</em></div>`;
        lastLevel = w.level;
      }
      html += renderEntryHtml(w, showSceneBadge);
    }

    dom.dictList.insertAdjacentHTML("beforeend", html);
    state.renderedCount = end;
  }

  // Event delegation for dictionary list audio clicks
  dom.dictList.addEventListener("click", (e) => {
    const wordTrigger = e.target.closest("[data-dict-play-word]");
    if (wordTrigger) {
      const w = wordById.get(wordTrigger.dataset.dictPlayWord);
      if (w) window.JapaneseAudio.playWord(w);
      return;
    }
    const exTrigger = e.target.closest("[data-dict-play-ex]");
    if (exTrigger) {
      const w = wordById.get(exTrigger.dataset.dictPlayEx);
      if (w && w.example) window.JapaneseAudio.playExample(w);
    }
  });

  // Progressive infinite scroll
  if ("IntersectionObserver" in window && dom.dictSentinel) {
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((en) => en.isIntersecting) && state.siteMode === "dict" && state.view !== "home") {
          appendNextBatch();
        }
      },
      { rootMargin: "320px" }
    );
    io.observe(dom.dictSentinel);
  }

  // ================= Audio UI Sync for Dictionary Mode =================
  window.JapaneseAudio.onStateChange((info) => {
    state.activeWordId = info.playing ? info.wordId : null;
    state.activeAudioType = info.playing ? info.type : null;

    if (state.siteMode !== "dict") {
      dom.dictNowPlaying.classList.add("hidden");
      return;
    }

    if (info.playing) {
      dom.dictNowPlaying.classList.remove("hidden");
      dom.dictNowText.textContent = info.label || "再生中…";
    } else {
      dom.dictNowPlaying.classList.add("hidden");
    }

    dom.btnScenePlay.textContent = info.playlist ? "■ 再生を止める" : "▶ 連続再生";

    dom.dictList.querySelectorAll(".dict-entry.is-playing").forEach((el) => el.classList.remove("is-playing"));
    dom.dictList.querySelectorAll(".speak-round.playing, .speak-mini.playing").forEach((el) => el.classList.remove("playing"));

    if (info.playing && info.wordId) {
      // Ensure card is rendered if playlist advances past current batch
      if (info.playlist && typeof info.index === "number") {
        while (state.renderedCount <= info.index && state.renderedCount < state.renderedList.length) {
          appendNextBatch();
        }
      }
      const row = dom.dictList.querySelector(`[data-dict-word="${info.wordId}"]`);
      if (row) {
        row.classList.add("is-playing");
        const btn = info.type === "example" ? row.querySelector(".speak-mini") : row.querySelector(".speak-round");
        if (btn) btn.classList.add("playing");
        if (info.playlist) row.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
    }
  });

  // ================= Bind Controls =================
  dom.modeSeal.addEventListener("click", () => {
    const order = ["level", "dict", "reader"];
    const next = order[(order.indexOf(state.siteMode) + 1) % order.length];
    setSiteMode(next, true);
  });

  dom.btnRandom10.addEventListener("click", openRandom10);

  dom.btnBackScenes.addEventListener("click", () => {
    window.JapaneseAudio.stopAll();
    dom.dictSearchInput.value = "";
    renderHome();
  });

  dom.btnPrevScene.addEventListener("click", () => {
    const idx = SCENES.findIndex((s) => s.id === state.currentSceneId);
    if (idx >= 0) openScene(SCENES[(idx - 1 + SCENES.length) % SCENES.length].id);
  });

  dom.btnNextScene.addEventListener("click", () => {
    const idx = SCENES.findIndex((s) => s.id === state.currentSceneId);
    if (idx >= 0) openScene(SCENES[(idx + 1) % SCENES.length].id);
  });

  let gSearchTimer = null;
  dom.dictSearchInput.addEventListener("input", () => {
    clearTimeout(gSearchTimer);
    gSearchTimer = setTimeout(() => {
      openGlobalSearch(dom.dictSearchInput.value);
    }, 160);
  });

  let sFilterTimer = null;
  dom.sceneFilterInput.addEventListener("input", () => {
    clearTimeout(sFilterTimer);
    sFilterTimer = setTimeout(() => {
      state.sceneFilterQuery = dom.sceneFilterInput.value;
      renderDetailEntries();
    }, 140);
  });

  dom.btnScenePlay.addEventListener("click", () => {
    if (window.JapaneseAudio.isPlaylistActive()) {
      window.JapaneseAudio.stopAll();
      return;
    }
    if (state.renderedList.length === 0) {
      showToast("再生できることばがありません");
      return;
    }
    window.JapaneseAudio.startPlaylist(state.renderedList, "both", 0);
  });

  dom.btnDictStop.addEventListener("click", () => window.JapaneseAudio.stopAll());

  // ================= Bootstrap =================
  buildDictionaryIndex();
  let savedMode = "level";
  try {
    const stored = localStorage.getItem(MODE_KEY);
    if (stored === "dict" || stored === "level" || stored === "reader") savedMode = stored;
  } catch (_) {}
  setSiteMode(savedMode, false);
})();
