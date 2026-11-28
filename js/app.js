/* =========================================================
   ことばの栞 · JLPT N5-N2 场景日语单词学习馆
   Main Application Controller
   ========================================================= */

(function () {
  const LEVELS = ["N5", "N4", "N3", "N2"];
  const LEVEL_META = {
    N5: { tier: "入门", color: "var(--n5)", soft: "var(--n5-soft)", title: "N5 入门级" },
    N4: { tier: "基础", color: "var(--n4)", soft: "var(--n4-soft)", title: "N4 基础级" },
    N3: { tier: "进阶", color: "var(--n3)", soft: "var(--n3-soft)", title: "N3 进阶级" },
    N2: { tier: "高级", color: "var(--n2)", soft: "var(--n2-soft)", title: "N2 高级" },
  };
  const DIFF_LABELS = {
    1: { text: "★ 基础", cls: "diff-1" },
    2: { text: "★★ 进阶", cls: "diff-2" },
    3: { text: "★★★ 难点", cls: "diff-3" },
  };
  const PAGE_SIZE = 48;
  const STORAGE_KEY = "kotoba_jlpt_progress_v1";

  // Flat index cache per level for fast filtering & search
  const levelFlatWords = {};
  let totalAllLevelsWords = 0;

  function buildIndexes() {
    totalAllLevelsWords = 0;
    for (const lvl of LEVELS) {
      const data = window.JLPT_DATA && window.JLPT_DATA[lvl];
      const list = [];
      if (data && Array.isArray(data.chapters)) {
        for (const ch of data.chapters) {
          for (const sec of ch.sections) {
            for (const w of sec.words) {
              list.push({
                ...w,
                level: lvl,
                chapterId: ch.id,
                chapterTitle: ch.title,
                sectionId: sec.id,
                sectionTitle: sec.title,
              });
            }
          }
        }
      }
      levelFlatWords[lvl] = list;
      totalAllLevelsWords += list.length;
    }
  }

  // Persisted user progress
  function loadProgress() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          status: parsed.status || {}, // wordId -> 'mastered' | 'review'
          starred: parsed.starred || {}, // wordId -> true
          prefs: parsed.prefs || {},
        };
      }
    } catch (_) {}
    return { status: {}, starred: {}, prefs: {} };
  }

  const progress = loadProgress();
  function saveProgress() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    } catch (_) {}
  }

  // Application State
  const appState = {
    level: progress.prefs.level && LEVELS.includes(progress.prefs.level) ? progress.prefs.level : "N5",
    scopeType: "section", // 'all' | 'starred' | 'chapter' | 'section'
    chapterId: null,
    sectionId: null,
    openChapters: {},
    difficulty: "all", // 'all' | '1' | '2' | '3'
    statusFilter: "all", // 'all' | 'unlearned' | 'review' | 'mastered' | 'starred'
    searchQuery: "",
    searchAllScenes: true,
    mode: "list", // 'list' | 'flashcard' | 'quiz'
    page: 1,
    hideKana: false,
    hideMeaning: false,
    hideTrans: false,
    activeWordId: null,
    activeAudioType: null,
    // Flashcard state
    fcWords: [],
    fcIndex: 0,
    fcFlipped: false,
    // Quiz state
    quizType: "meaning", // 'meaning' | 'listening'
    quizQueue: [],
    quizIndex: 0,
    quizCorrect: 0,
    quizStreak: 0,
    quizAnswered: false,
    quizWrongList: [],
  };

  // DOM References
  const dom = {
    levelCardsContainer: document.getElementById("levelCardsContainer"),
    sidebar: document.getElementById("sidebar"),
    sidebarBackdrop: document.getElementById("sidebarBackdrop"),
    sidebarLevelTag: document.getElementById("sidebarLevelTag"),
    sidebarAllCount: document.getElementById("sidebarAllCount"),
    sidebarStarCount: document.getElementById("sidebarStarCount"),
    btnSelectAllLevel: document.getElementById("btnSelectAllLevel"),
    btnSelectStarred: document.getElementById("btnSelectStarred"),
    chapterTree: document.getElementById("chapterTree"),
    sceneBreadcrumb: document.getElementById("sceneBreadcrumb"),
    sceneHeading: document.getElementById("sceneHeading"),
    diffCountAll: document.getElementById("diffCountAll"),
    diffCount1: document.getElementById("diffCount1"),
    diffCount2: document.getElementById("diffCount2"),
    diffCount3: document.getElementById("diffCount3"),
    statusFilter: document.getElementById("statusFilter"),
    searchInput: document.getElementById("searchInput"),
    searchAllScenes: document.getElementById("searchAllScenes"),
    toggleHideKana: document.getElementById("toggleHideKana"),
    toggleHideMeaning: document.getElementById("toggleHideMeaning"),
    toggleHideTrans: document.getElementById("toggleHideTrans"),
    maskControls: document.getElementById("maskControls"),
    overallMasteredText: document.getElementById("overallMasteredText"),
    // Audio bar
    btnPlaylistToggle: document.getElementById("btnPlaylistToggle"),
    playAllText: document.getElementById("playAllText"),
    btnAudioStop: document.getElementById("btnAudioStop"),
    playlistMode: document.getElementById("playlistMode"),
    audioEngineSelect: document.getElementById("audioEngineSelect"),
    voiceSelect: document.getElementById("voiceSelect"),
    audioStatusBanner: document.getElementById("audioStatusBanner"),
    audioStatusText: document.getElementById("audioStatusText"),
    // Views
    viewList: document.getElementById("viewList"),
    viewFlashcard: document.getElementById("viewFlashcard"),
    viewQuiz: document.getElementById("viewQuiz"),
    listSummaryText: document.getElementById("listSummaryText"),
    btnMarkSceneMastered: document.getElementById("btnMarkSceneMastered"),
    vocabGrid: document.getElementById("vocabGrid"),
    paginationBar: document.getElementById("paginationBar"),
    // Flashcard
    fcCounter: document.getElementById("fcCounter"),
    btnFcShuffle: document.getElementById("btnFcShuffle"),
    fcAutoPlay: document.getElementById("fcAutoPlay"),
    flashcardEl: document.getElementById("flashcardEl"),
    fcDiffBadge: document.getElementById("fcDiffBadge"),
    fcDiffBadgeBack: document.getElementById("fcDiffBadgeBack"),
    fcSceneTag: document.getElementById("fcSceneTag"),
    fcStarBtn: document.getElementById("fcStarBtn"),
    fcStarBtnBack: document.getElementById("fcStarBtnBack"),
    fcWord: document.getElementById("fcWord"),
    fcKanaFront: document.getElementById("fcKanaFront"),
    fcWordBack: document.getElementById("fcWordBack"),
    fcMeaning: document.getElementById("fcMeaning"),
    fcExampleBox: document.getElementById("fcExampleBox"),
    fcExampleJp: document.getElementById("fcExampleJp"),
    fcExampleCn: document.getElementById("fcExampleCn"),
    fcPlayWord: document.getElementById("fcPlayWord"),
    fcPlayWordBack: document.getElementById("fcPlayWordBack"),
    fcPlayExample: document.getElementById("fcPlayExample"),
    btnFcPrev: document.getElementById("btnFcPrev"),
    btnFcNext: document.getElementById("btnFcNext"),
    // Quiz
    quizProgress: document.getElementById("quizProgress"),
    quizAccuracy: document.getElementById("quizAccuracy"),
    quizStreak: document.getElementById("quizStreak"),
    quizCard: document.getElementById("quizCard"),
    quizSummary: document.getElementById("quizSummary"),
    quizDiffBadge: document.getElementById("quizDiffBadge"),
    quizSceneTag: document.getElementById("quizSceneTag"),
    quizQuestionWord: document.getElementById("quizQuestionWord"),
    quizQuestionKana: document.getElementById("quizQuestionKana"),
    btnQuizPlayWord: document.getElementById("btnQuizPlayWord"),
    btnQuizPlayExample: document.getElementById("btnQuizPlayExample"),
    quizOptions: document.getElementById("quizOptions"),
    quizFeedback: document.getElementById("quizFeedback"),
    quizFeedbackMsg: document.getElementById("quizFeedbackMsg"),
    quizFeedbackExample: document.getElementById("quizFeedbackExample"),
    btnQuizNext: document.getElementById("btnQuizNext"),
    quizScoreBig: document.getElementById("quizScoreBig"),
    quizSummaryNote: document.getElementById("quizSummaryNote"),
    btnQuizRestart: document.getElementById("btnQuizRestart"),
    btnQuizWrongOnly: document.getElementById("btnQuizWrongOnly"),
    // Theme & mobile
    btnThemeToggle: document.getElementById("btnThemeToggle"),
    iconSun: document.getElementById("iconSun"),
    iconMoon: document.getElementById("iconMoon"),
    btnMobileMenu: document.getElementById("btnMobileMenu"),
    btnCloseSidebar: document.getElementById("btnCloseSidebar"),
    toast: document.getElementById("toast"),
  };

  let toastTimer = null;
  function showToast(msg) {
    dom.toast.textContent = msg;
    dom.toast.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => dom.toast.classList.add("hidden"), 2400);
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // Select default first chapter & section when switching levels
  function selectLevel(lvl, keepScope = false) {
    window.JapaneseAudio.stopAll();
    appState.level = lvl;
    progress.prefs.level = lvl;
    saveProgress();
    document.body.setAttribute("data-level", lvl);

    const data = window.JLPT_DATA[lvl];
    if (!keepScope && data && data.chapters.length > 0) {
      const firstCh = data.chapters[0];
      appState.openChapters = { [firstCh.id]: true };
      appState.scopeType = "section";
      appState.chapterId = firstCh.id;
      appState.sectionId = firstCh.sections[0] ? firstCh.sections[0].id : null;
    }
    appState.page = 1;
    renderAll();
  }

  // Get base words before difficulty filter (for live difficulty counts)
  function getScopeBaseWords() {
    const allInLevel = levelFlatWords[appState.level] || [];
    const q = appState.searchQuery.trim().toLowerCase();

    let base = allInLevel;
    if (!(q && appState.searchAllScenes)) {
      if (appState.scopeType === "starred") {
        base = allInLevel.filter((w) => !!progress.starred[w.id]);
      } else if (appState.scopeType === "chapter" && appState.chapterId) {
        base = allInLevel.filter((w) => w.chapterId === appState.chapterId);
      } else if (appState.scopeType === "section" && appState.sectionId) {
        base = allInLevel.filter((w) => w.sectionId === appState.sectionId);
      }
    }

    if (q) {
      base = base.filter(
        (w) =>
          w.word.toLowerCase().includes(q) ||
          (w.kana && w.kana.toLowerCase().includes(q)) ||
          (w.meaning && w.meaning.toLowerCase().includes(q)) ||
          (w.example && w.example.toLowerCase().includes(q)) ||
          (w.translation && w.translation.toLowerCase().includes(q))
      );
    }

    // Apply status filter
    if (appState.statusFilter !== "all") {
      base = base.filter((w) => {
        const st = progress.status[w.id] || "unlearned";
        if (appState.statusFilter === "starred") return !!progress.starred[w.id];
        return st === appState.statusFilter;
      });
    }
    return base;
  }

  function getFilteredWords() {
    const base = getScopeBaseWords();
    if (appState.difficulty === "all") return base;
    const d = Number(appState.difficulty);
    return base.filter((w) => w.difficulty === d);
  }

  // ================= Render: Top 4 JLPT Level Cards =================
  function renderLevelCards() {
    let totalMastered = 0;
    const html = LEVELS.map((lvl) => {
      const data = window.JLPT_DATA[lvl];
      const meta = LEVEL_META[lvl];
      const words = levelFlatWords[lvl] || [];
      const mastered = words.reduce((acc, w) => acc + (progress.status[w.id] === "mastered" ? 1 : 0), 0);
      totalMastered += mastered;
      const pct = words.length ? Math.round((mastered / words.length) * 100) : 0;
      const isActive = appState.level === lvl;
      return `
        <button class="level-card ${isActive ? "active" : ""}" data-lvl="${lvl}"
          style="--lvl-color:${meta.color};--lvl-soft:${meta.soft}">
          <div class="level-card-top">
            <span class="level-pill">JLPT ${lvl}</span>
            <span class="level-tier-tag">${meta.tier}</span>
          </div>
          <div class="level-meta">
            <span>${data.chapterCount} 大场景 · ${data.sectionCount} 小节</span>
            <strong>${data.totalWords} 词</strong>
          </div>
          <div class="level-progress-track" title="已掌握 ${mastered}/${words.length} (${pct}%)">
            <div class="level-progress-fill" style="width:${pct}%"></div>
          </div>
        </button>
      `;
    }).join("");

    dom.levelCardsContainer.innerHTML = html;
    dom.overallMasteredText.textContent = `已掌握 ${totalMastered} / ${totalAllLevelsWords}`;

    dom.levelCardsContainer.querySelectorAll(".level-card").forEach((btn) => {
      btn.addEventListener("click", () => selectLevel(btn.dataset.lvl));
    });
  }

  // ================= Render: Sidebar Scene Tree =================
  function renderSidebar() {
    const data = window.JLPT_DATA[appState.level];
    const allWords = levelFlatWords[appState.level] || [];
    const starredCount = allWords.filter((w) => progress.starred[w.id]).length;

    dom.sidebarLevelTag.textContent = `${LEVEL_META[appState.level].title} · 场景目录`;
    dom.sidebarAllCount.textContent = allWords.length;
    dom.sidebarStarCount.textContent = starredCount;

    dom.btnSelectAllLevel.classList.toggle("active", appState.scopeType === "all");
    dom.btnSelectStarred.classList.toggle("active", appState.scopeType === "starred");

    const treeHtml = data.chapters
      .map((ch) => {
        const isOpen = !!appState.openChapters[ch.id];
        const isChActive = appState.scopeType === "chapter" && appState.chapterId === ch.id;
        const secHtml = ch.sections
          .map((sec) => {
            const isSecActive = appState.scopeType === "section" && appState.sectionId === sec.id;
            const secMastered = sec.words.every((w) => progress.status[w.id] === "mastered");
            return `
              <button class="section-item ${isSecActive ? "active" : ""}" data-ch="${ch.id}" data-sec="${sec.id}">
                <span class="section-item-title">${escapeHtml(sec.title)}</span>
                <span class="section-item-meta">
                  ${secMastered ? '<span class="mini-done-dot" title="本节全部已掌握"></span>' : ""}
                  <span class="count-pill">${sec.count}</span>
                </span>
              </button>
            `;
          })
          .join("");

        return `
          <div class="chapter-group ${isOpen ? "open" : ""}" data-ch-group="${ch.id}">
            <button class="chapter-header ${isChActive ? "chapter-active" : ""}" data-ch-toggle="${ch.id}">
              <span class="chapter-header-left">
                <span class="chapter-chevron">▶</span>
                <span class="chapter-name">${escapeHtml(ch.title)}</span>
              </span>
              <span class="count-pill">${ch.count}</span>
            </button>
            <div class="section-list">
              <button class="section-item ${isChActive ? "active" : ""}" data-ch-all="${ch.id}">
                <span class="section-item-title">📂 查看本章全部场景</span>
                <span class="count-pill">${ch.count}</span>
              </button>
              ${secHtml}
            </div>
          </div>
        `;
      })
      .join("");

    dom.chapterTree.innerHTML = treeHtml;

    // Accordion toggle
    dom.chapterTree.querySelectorAll("[data-ch-toggle]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const chId = btn.dataset.chToggle;
        appState.openChapters[chId] = !appState.openChapters[chId];
        renderSidebar();
      });
    });

    // Whole chapter select
    dom.chapterTree.querySelectorAll("[data-ch-all]").forEach((btn) => {
      btn.addEventListener("click", () => {
        window.JapaneseAudio.stopAll();
        appState.scopeType = "chapter";
        appState.chapterId = btn.dataset.chAll;
        appState.sectionId = null;
        appState.page = 1;
        closeMobileSidebar();
        renderAll();
      });
    });

    // Individual section select
    dom.chapterTree.querySelectorAll("[data-sec]").forEach((btn) => {
      btn.addEventListener("click", () => {
        window.JapaneseAudio.stopAll();
        appState.scopeType = "section";
        appState.chapterId = btn.dataset.ch;
        appState.sectionId = btn.dataset.sec;
        appState.page = 1;
        closeMobileSidebar();
        renderAll();
      });
    });
  }

  // ================= Render: Banner & Difficulty Counts =================
  function renderBannerAndFilters() {
    const data = window.JLPT_DATA[appState.level];
    const q = appState.searchQuery.trim();
    const lvlTitle = LEVEL_META[appState.level].title;

    if (q && appState.searchAllScenes) {
      dom.sceneBreadcrumb.textContent = `${lvlTitle} · 全级搜索`;
      dom.sceneHeading.textContent = `搜索 “${q}”`;
    } else if (appState.scopeType === "all") {
      dom.sceneBreadcrumb.textContent = `${lvlTitle} · 全部 ${data.chapterCount} 个大场景`;
      dom.sceneHeading.textContent = `${lvlTitle} · 全部单词`;
    } else if (appState.scopeType === "starred") {
      dom.sceneBreadcrumb.textContent = `${lvlTitle} · 个人收藏`;
      dom.sceneHeading.textContent = `⭐ 本级生词收藏本`;
    } else if (appState.scopeType === "chapter") {
      const ch = data.chapters.find((c) => c.id === appState.chapterId);
      dom.sceneBreadcrumb.textContent = `${lvlTitle} · 整章场景`;
      dom.sceneHeading.textContent = ch ? ch.title : "章节词汇";
    } else {
      const ch = data.chapters.find((c) => c.id === appState.chapterId);
      const sec = ch ? ch.sections.find((s) => s.id === appState.sectionId) : null;
      dom.sceneBreadcrumb.textContent = `${lvlTitle} · ${ch ? ch.title : ""}`;
      dom.sceneHeading.textContent = sec ? sec.title : "场景词汇";
    }

    // Difficulty counts from scopeBaseWords
    const base = getScopeBaseWords();
    let d1 = 0, d2 = 0, d3 = 0;
    for (const w of base) {
      if (w.difficulty === 1) d1++;
      else if (w.difficulty === 2) d2++;
      else d3++;
    }
    dom.diffCountAll.textContent = base.length;
    dom.diffCount1.textContent = d1;
    dom.diffCount2.textContent = d2;
    dom.diffCount3.textContent = d3;

    document.querySelectorAll("[data-diff]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.diff === String(appState.difficulty));
    });

    // Mode tabs
    document.querySelectorAll(".mode-btn").forEach((btn) => {
      const active = btn.dataset.mode === appState.mode;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });

    dom.maskControls.classList.toggle("hidden", appState.mode !== "list");
    dom.viewList.classList.toggle("hidden", appState.mode !== "list");
    dom.viewFlashcard.classList.toggle("hidden", appState.mode !== "flashcard");
    dom.viewQuiz.classList.toggle("hidden", appState.mode !== "quiz");
  }

  // ================= Render: List Mode =================
  function renderListView() {
    const words = getFilteredWords();
    const total = words.length;
    const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    if (appState.page > totalPages) appState.page = totalPages;

    const start = (appState.page - 1) * PAGE_SIZE;
    const pageWords = words.slice(start, start + PAGE_SIZE);
    const masteredInScope = words.filter((w) => progress.status[w.id] === "mastered").length;

    dom.listSummaryText.textContent = `当前筛选共 ${total} 个单词 · 已掌握 ${masteredInScope} 个${totalPages > 1 ? ` · 第 ${appState.page}/${totalPages} 页` : ""}`;

    if (pageWords.length === 0) {
      dom.vocabGrid.innerHTML = `
        <div class="empty-state">
          <h3>没有找到符合条件的单词</h3>
          <p>请尝试切换学习难度、清除搜索关键词，或选择其他场景。</p>
        </div>
      `;
      dom.paginationBar.innerHTML = "";
      return;
    }

    const showSceneTag = appState.scopeType !== "section" || (appState.searchQuery.trim() && appState.searchAllScenes);

    dom.vocabGrid.innerHTML = pageWords
      .map((w) => {
        const diff = DIFF_LABELS[w.difficulty] || DIFF_LABELS[2];
        const st = progress.status[w.id] || "";
        const isStar = !!progress.starred[w.id];
        const isPlaying = appState.activeWordId === w.id;
        const isWordPlaying = isPlaying && appState.activeAudioType === "word";
        const isExPlaying = isPlaying && appState.activeAudioType === "example";

        return `
          <article class="vocab-card ${isPlaying ? "is-playing" : ""} ${st ? "status-" + st : ""}" data-word-id="${w.id}">
            <div class="card-meta-row">
              <div class="card-meta-left">
                <span class="word-num">#${escapeHtml(w.num)}</span>
                <span class="diff-badge ${diff.cls}">${diff.text}</span>
                ${showSceneTag ? `<span class="scene-mini-tag" title="${escapeHtml(w.sectionTitle)}">${escapeHtml(w.sectionTitle)}</span>` : ""}
              </div>
              <div class="card-actions">
                <button class="mini-action-btn ${st === "review" ? "active-review" : ""}" data-set-status="review" data-id="${w.id}" title="标记为需复习">复习</button>
                <button class="mini-action-btn ${st === "mastered" ? "active-mastered" : ""}" data-set-status="mastered" data-id="${w.id}" title="标记为已掌握">✓ 掌握</button>
                <button class="star-btn ${isStar ? "starred" : ""}" data-toggle-star="${w.id}" title="${isStar ? "取消收藏" : "加入生词本"}">${isStar ? "★" : "☆"}</button>
              </div>
            </div>

            <div class="card-word-row">
              <div>
                <div class="word-primary" data-play-word="${w.id}" title="点击朗读单词">${escapeHtml(w.word)}</div>
                ${w.kana ? `<div class="word-kana ${appState.hideKana ? "masked" : ""}" data-reveal>${escapeHtml(w.kana)}</div>` : ""}
              </div>
              <button class="audio-btn ${isWordPlaying ? "playing" : ""}" data-play-word="${w.id}" title="播放单词音频">
                🔊 单词
              </button>
            </div>

            <div>
              <div class="word-meaning ${appState.hideMeaning ? "masked" : ""}" data-reveal>${escapeHtml(w.meaning)}</div>
              ${w.note ? `<span class="word-note">${escapeHtml(w.note)}</span>` : ""}
            </div>

            ${
              w.example
                ? `
              <div class="card-example-box">
                <div class="example-top">
                  <div class="example-jp" data-play-example="${w.id}" title="点击朗读例句">${escapeHtml(w.example)}</div>
                  <button class="audio-btn ${isExPlaying ? "playing" : ""}" data-play-example="${w.id}" title="播放例句音频">
                    🔊 例句
                  </button>
                </div>
                ${w.translation ? `<div class="example-cn ${appState.hideTrans ? "masked" : ""}" data-reveal>${escapeHtml(w.translation)}</div>` : ""}
              </div>
            `
                : ""
            }
          </article>
        `;
      })
      .join("");

    // Bind card events via delegation on current render
    const pageMap = new Map(pageWords.map((w) => [w.id, w]));

    dom.vocabGrid.querySelectorAll("[data-play-word]").forEach((el) => {
      el.addEventListener("click", () => {
        const w = pageMap.get(el.dataset.playWord);
        if (w) window.JapaneseAudio.playWord(w);
      });
    });

    dom.vocabGrid.querySelectorAll("[data-play-example]").forEach((el) => {
      el.addEventListener("click", () => {
        const w = pageMap.get(el.dataset.playExample);
        if (w) window.JapaneseAudio.playExample(w);
      });
    });

    dom.vocabGrid.querySelectorAll("[data-set-status]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.id;
        const targetStatus = btn.dataset.setStatus;
        if (progress.status[id] === targetStatus) {
          delete progress.status[id];
        } else {
          progress.status[id] = targetStatus;
        }
        saveProgress();
        renderLevelCards();
        renderSidebar();
        renderBannerAndFilters();
        renderListView();
      });
    });

    dom.vocabGrid.querySelectorAll("[data-toggle-star]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.toggleStar;
        if (progress.starred[id]) delete progress.starred[id];
        else progress.starred[id] = true;
        saveProgress();
        renderSidebar();
        renderListView();
      });
    });

    dom.vocabGrid.querySelectorAll("[data-reveal]").forEach((el) => {
      el.addEventListener("click", () => {
        if (el.classList.contains("masked")) el.classList.toggle("revealed");
      });
    });

    // Pagination
    if (totalPages <= 1) {
      dom.paginationBar.innerHTML = "";
    } else {
      let pagHtml = `<button class="page-btn" data-page="${appState.page - 1}" ${appState.page <= 1 ? "disabled" : ""}>上一页</button>`;
      for (let p = 1; p <= totalPages; p++) {
        if (p === 1 || p === totalPages || Math.abs(p - appState.page) <= 2) {
          pagHtml += `<button class="page-btn ${p === appState.page ? "active" : ""}" data-page="${p}">${p}</button>`;
        } else if (Math.abs(p - appState.page) === 3) {
          pagHtml += `<span style="padding:0 4px;color:var(--text-muted)">…</span>`;
        }
      }
      pagHtml += `<button class="page-btn" data-page="${appState.page + 1}" ${appState.page >= totalPages ? "disabled" : ""}>下一页</button>`;
      dom.paginationBar.innerHTML = pagHtml;

      dom.paginationBar.querySelectorAll("[data-page]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const p = Number(btn.dataset.page);
          if (p >= 1 && p <= totalPages) {
            appState.page = p;
            renderListView();
            window.scrollTo({ top: 0, behavior: "smooth" });
          }
        });
      });
    }
  }

  // ================= Mode 2: Flashcard View =================
  function initFlashcards(shuffle = false) {
    let words = [...getFilteredWords()];
    if (shuffle) {
      for (let i = words.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [words[i], words[j]] = [words[j], words[i]];
      }
    }
    appState.fcWords = words;
    appState.fcIndex = 0;
    appState.fcFlipped = false;
    renderFlashcard();
  }

  function renderFlashcard(autoSpeak = false) {
    const words = appState.fcWords;
    if (!words || words.length === 0) {
      dom.fcCounter.textContent = "0 / 0";
      dom.fcWord.textContent = "暂无词汇";
      dom.fcKanaFront.textContent = "请切换其他场景或难度筛选";
      dom.fcMeaning.textContent = "";
      dom.fcExampleBox.classList.add("hidden");
      return;
    }
    if (appState.fcIndex >= words.length) appState.fcIndex = 0;
    if (appState.fcIndex < 0) appState.fcIndex = words.length - 1;

    const w = words[appState.fcIndex];
    const diff = DIFF_LABELS[w.difficulty] || DIFF_LABELS[2];
    const isStar = !!progress.starred[w.id];

    dom.fcCounter.textContent = `${appState.fcIndex + 1} / ${words.length}`;
    dom.flashcardEl.classList.toggle("flipped", appState.fcFlipped);

    dom.fcDiffBadge.textContent = diff.text;
    dom.fcDiffBadge.className = `diff-badge ${diff.cls}`;
    dom.fcDiffBadgeBack.textContent = diff.text;
    dom.fcDiffBadgeBack.className = `diff-badge ${diff.cls}`;
    dom.fcSceneTag.textContent = w.sectionTitle;

    dom.fcStarBtn.textContent = isStar ? "★" : "☆";
    dom.fcStarBtn.classList.toggle("starred", isStar);
    dom.fcStarBtnBack.textContent = isStar ? "★" : "☆";
    dom.fcStarBtnBack.classList.toggle("starred", isStar);

    dom.fcWord.textContent = w.word;
    dom.fcKanaFront.textContent = w.kana || "";
    dom.fcWordBack.textContent = w.kana ? `${w.word}（${w.kana}）` : w.word;
    dom.fcMeaning.textContent = w.meaning;

    if (w.example) {
      dom.fcExampleBox.classList.remove("hidden");
      dom.fcExampleJp.textContent = w.example;
      dom.fcExampleCn.textContent = w.translation || "";
      dom.fcPlayExample.classList.remove("hidden");
    } else {
      dom.fcExampleBox.classList.remove("hidden");
      dom.fcExampleJp.textContent = "（本词条暂无例句）";
      dom.fcExampleCn.textContent = "";
      dom.fcPlayExample.classList.add("hidden");
    }

    if (autoSpeak && dom.fcAutoPlay.checked) {
      window.JapaneseAudio.playWord(w);
    }
  }

  // ================= Mode 3: Listening & Meaning Quiz =================
  function startQuiz(customList = null) {
    const pool = customList || getFilteredWords();
    if (pool.length < 4) {
      // Fallback to entire level if filtered scene has < 4 words
      showToast("当前筛选不足 4 个词，已自动扩展至本等级词库出题");
    }
    const source = pool.length >= 4 ? pool : (levelFlatWords[appState.level] || []);
    const shuffled = [...source].sort(() => Math.random() - 0.5);
    appState.quizQueue = shuffled.slice(0, Math.min(10, shuffled.length));
    appState.quizIndex = 0;
    appState.quizCorrect = 0;
    appState.quizStreak = 0;
    appState.quizWrongList = [];
    appState.quizAnswered = false;

    dom.quizSummary.classList.add("hidden");
    dom.quizCard.classList.remove("hidden");
    renderQuizQuestion();
  }

  function renderQuizQuestion() {
    const q = appState.quizQueue[appState.quizIndex];
    if (!q) {
      showQuizSummary();
      return;
    }
    appState.quizAnswered = false;
    const diff = DIFF_LABELS[q.difficulty] || DIFF_LABELS[2];
    const total = appState.quizQueue.length;
    const answeredCount = appState.quizIndex;
    const acc = answeredCount === 0 ? 100 : Math.round((appState.quizCorrect / answeredCount) * 100);

    dom.quizProgress.textContent = `${appState.quizIndex + 1}/${total}`;
    dom.quizAccuracy.textContent = `${acc}%`;
    dom.quizStreak.textContent = appState.quizStreak;

    dom.quizDiffBadge.textContent = diff.text;
    dom.quizDiffBadge.className = `diff-badge ${diff.cls}`;
    dom.quizSceneTag.textContent = q.sectionTitle;

    if (appState.quizType === "listening") {
      dom.quizQuestionWord.textContent = "🎧 请听发音选择正确单词";
      dom.quizQuestionKana.textContent = "（盲听模式 · 点击下方按钮可重播）";
    } else {
      dom.quizQuestionWord.textContent = q.word;
      dom.quizQuestionKana.textContent = q.kana || "";
    }

    dom.btnQuizPlayExample.classList.toggle("hidden", !q.example);
    dom.quizFeedback.classList.add("hidden");

    // Pick 3 distractors from the same level
    const levelPool = levelFlatWords[appState.level] || [];
    const distractors = [];
    const usedMeanings = new Set([q.meaning]);
    let tries = 0;
    while (distractors.length < 3 && tries < 200) {
      tries++;
      const cand = levelPool[Math.floor(Math.random() * levelPool.length)];
      if (cand && cand.id !== q.id && !usedMeanings.has(cand.meaning)) {
        usedMeanings.add(cand.meaning);
        distractors.push(cand);
      }
    }
    const options = [q, ...distractors].sort(() => Math.random() - 0.5);

    dom.quizOptions.innerHTML = options
      .map((opt, idx) => {
        const label =
          appState.quizType === "listening"
            ? `${escapeHtml(opt.word)}${opt.kana ? `（${escapeHtml(opt.kana)}）` : ""} · ${escapeHtml(opt.meaning)}`
            : escapeHtml(opt.meaning);
        return `<button class="quiz-opt" data-opt-id="${opt.id}"><strong>${String.fromCharCode(65 + idx)}.</strong> ${label}</button>`;
      })
      .join("");

    dom.quizOptions.querySelectorAll(".quiz-opt").forEach((btn) => {
      btn.addEventListener("click", () => handleQuizAnswer(btn, q));
    });

    // Auto-play word audio on new question
    window.JapaneseAudio.playWord(q);
  }

  function handleQuizAnswer(btn, question) {
    if (appState.quizAnswered) return;
    appState.quizAnswered = true;
    const chosenId = btn.dataset.optId;
    const isCorrect = chosenId === question.id;

    dom.quizOptions.querySelectorAll(".quiz-opt").forEach((b) => {
      b.disabled = true;
      if (b.dataset.optId === question.id) b.classList.add("correct");
      else if (b === btn && !isCorrect) b.classList.add("wrong");
    });

    if (isCorrect) {
      appState.quizCorrect++;
      appState.quizStreak++;
      dom.quizFeedbackMsg.textContent = `✅ 回答正确！${question.word}${question.kana ? "（" + question.kana + "）" : ""} = ${question.meaning}`;
    } else {
      appState.quizStreak = 0;
      appState.quizWrongList.push(question);
      progress.status[question.id] = "review";
      saveProgress();
      dom.quizFeedbackMsg.textContent = `❌ 正确答案：${question.word}${question.kana ? "（" + question.kana + "）" : ""} = ${question.meaning}（已自动加入需复习）`;
    }

    if (appState.quizType === "listening") {
      dom.quizQuestionWord.textContent = question.word;
      dom.quizQuestionKana.textContent = question.kana || "";
    }

    dom.quizFeedbackExample.textContent = question.example
      ? `例句：${question.example}${question.translation ? " — " + question.translation : ""}`
      : "";
    dom.quizFeedback.classList.remove("hidden");
    dom.quizStreak.textContent = appState.quizStreak;
    dom.quizAccuracy.textContent = `${Math.round((appState.quizCorrect / (appState.quizIndex + 1)) * 100)}%`;
  }

  function showQuizSummary() {
    dom.quizCard.classList.add("hidden");
    dom.quizSummary.classList.remove("hidden");
    const total = appState.quizQueue.length;
    const pct = total ? Math.round((appState.quizCorrect / total) * 100) : 0;
    dom.quizScoreBig.textContent = `${appState.quizCorrect} / ${total}`;
    dom.quizSummaryNote.textContent =
      pct >= 90
        ? "太棒了！这组词汇掌握得非常扎实！"
        : pct >= 70
        ? "表现不错，可以把错题再听读巩固一遍。"
        : "多听多练几次效果最好，错题已自动标记为「需复习」。";
    dom.btnQuizWrongOnly.classList.toggle("hidden", appState.quizWrongList.length === 0);
  }

  // ================= Audio UI Sync =================
  function setupAudioCallbacks() {
    window.JapaneseAudio.onStateChange((info) => {
      appState.activeWordId = info.playing ? info.wordId : null;
      appState.activeAudioType = info.playing ? info.type : null;

      if (info.error) {
        showToast(info.error);
      }

      if (info.playing) {
        dom.audioStatusBanner.classList.remove("hidden");
        dom.audioStatusText.textContent = info.label || "正在朗读日语...";
        dom.btnAudioStop.disabled = false;
      } else {
        dom.audioStatusBanner.classList.add("hidden");
        dom.btnAudioStop.disabled = true;
      }

      dom.playAllText.textContent = info.playlist ? "停止连播" : "场景连播 (磨耳朵)";

      // Highlight active card & button without rebuilding entire DOM when possible
      document.querySelectorAll(".vocab-card.is-playing").forEach((el) => el.classList.remove("is-playing"));
      document.querySelectorAll(".audio-btn.playing").forEach((el) => el.classList.remove("playing"));

      if (info.playing && info.wordId && appState.mode === "list") {
        // If playlist moved to another page, switch page
        if (info.playlist && typeof info.index === "number") {
          const targetPage = Math.floor(info.index / PAGE_SIZE) + 1;
          if (targetPage !== appState.page) {
            appState.page = targetPage;
            renderListView();
          }
        }
        const card = dom.vocabGrid.querySelector(`[data-word-id="${info.wordId}"]`);
        if (card) {
          card.classList.add("is-playing");
          const btnAttr = info.type === "example" ? `[data-play-example="${info.wordId}"]` : `[data-play-word="${info.wordId}"]`;
          const btn = card.querySelector(`.audio-btn${btnAttr}`);
          if (btn) btn.classList.add("playing");
          if (info.playlist) {
            card.scrollIntoView({ behavior: "smooth", block: "nearest" });
          }
        }
      }
    });

    function populateVoices() {
      const voices = window.JapaneseAudio.getVoices();
      if (voices.length > 0) {
        dom.voiceSelect.innerHTML = voices
          .map((v) => `<option value="${escapeHtml(v.voiceURI)}">${escapeHtml(v.name)}</option>`)
          .join("");
        dom.voiceSelect.style.display = dom.audioEngineSelect.value === "speech" ? "inline-block" : "none";
      } else {
        dom.voiceSelect.style.display = "none";
      }
    }
    populateVoices();
    window.addEventListener("jlpt-voices-ready", populateVoices);
  }

  // ================= Mobile Drawer & Theme =================
  function openMobileSidebar() {
    dom.sidebar.classList.add("mobile-open");
    dom.sidebarBackdrop.classList.add("mobile-open");
  }
  function closeMobileSidebar() {
    dom.sidebar.classList.remove("mobile-open");
    dom.sidebarBackdrop.classList.remove("mobile-open");
  }

  function applyTheme(dark) {
    document.body.classList.toggle("dark", dark);
    dom.iconSun.style.display = dark ? "block" : "none";
    dom.iconMoon.style.display = dark ? "none" : "block";
    progress.prefs.dark = dark;
    saveProgress();
  }

  // ================= Render All =================
  function renderAll() {
    renderLevelCards();
    renderSidebar();
    renderBannerAndFilters();
    if (appState.mode === "list") {
      renderListView();
    } else if (appState.mode === "flashcard") {
      initFlashcards(false);
    } else if (appState.mode === "quiz") {
      startQuiz();
    }
  }

  // ================= Event Bindings =================
  function bindEvents() {
    // Quick sidebar buttons
    dom.btnSelectAllLevel.addEventListener("click", () => {
      window.JapaneseAudio.stopAll();
      appState.scopeType = "all";
      appState.chapterId = null;
      appState.sectionId = null;
      appState.page = 1;
      closeMobileSidebar();
      renderAll();
    });

    dom.btnSelectStarred.addEventListener("click", () => {
      window.JapaneseAudio.stopAll();
      appState.scopeType = "starred";
      appState.chapterId = null;
      appState.sectionId = null;
      appState.page = 1;
      closeMobileSidebar();
      renderAll();
    });

    // Difficulty chips
    document.querySelectorAll("[data-diff]").forEach((btn) => {
      btn.addEventListener("click", () => {
        appState.difficulty = btn.dataset.diff;
        appState.page = 1;
        renderBannerAndFilters();
        if (appState.mode === "list") renderListView();
        else if (appState.mode === "flashcard") initFlashcards(false);
        else if (appState.mode === "quiz") startQuiz();
      });
    });

    // Status filter
    dom.statusFilter.addEventListener("change", () => {
      appState.statusFilter = dom.statusFilter.value;
      appState.page = 1;
      renderBannerAndFilters();
      if (appState.mode === "list") renderListView();
      else if (appState.mode === "flashcard") initFlashcards(false);
      else if (appState.mode === "quiz") startQuiz();
    });

    // Search
    let searchTimer = null;
    dom.searchInput.addEventListener("input", () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        appState.searchQuery = dom.searchInput.value;
        appState.page = 1;
        renderBannerAndFilters();
        if (appState.mode === "list") renderListView();
        else if (appState.mode === "flashcard") initFlashcards(false);
      }, 150);
    });
    dom.searchAllScenes.addEventListener("change", () => {
      appState.searchAllScenes = dom.searchAllScenes.checked;
      appState.page = 1;
      renderBannerAndFilters();
      if (appState.mode === "list") renderListView();
    });

    // Active recall masks
    dom.toggleHideKana.addEventListener("change", () => {
      appState.hideKana = dom.toggleHideKana.checked;
      renderListView();
    });
    dom.toggleHideMeaning.addEventListener("change", () => {
      appState.hideMeaning = dom.toggleHideMeaning.checked;
      renderListView();
    });
    dom.toggleHideTrans.addEventListener("change", () => {
      appState.hideTrans = dom.toggleHideTrans.checked;
      renderListView();
    });

    // Mark current page mastered
    dom.btnMarkSceneMastered.addEventListener("click", () => {
      const words = getFilteredWords();
      const start = (appState.page - 1) * PAGE_SIZE;
      const pageWords = words.slice(start, start + PAGE_SIZE);
      pageWords.forEach((w) => {
        progress.status[w.id] = "mastered";
      });
      saveProgress();
      renderAll();
      showToast(`已将本页 ${pageWords.length} 个单词标记为「已掌握」`);
    });

    // Mode switcher
    document.querySelectorAll(".mode-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        window.JapaneseAudio.stopAll();
        appState.mode = btn.dataset.mode;
        renderBannerAndFilters();
        if (appState.mode === "list") renderListView();
        else if (appState.mode === "flashcard") initFlashcards(false);
        else if (appState.mode === "quiz") startQuiz();
      });
    });

    // Audio controls
    dom.btnPlaylistToggle.addEventListener("click", () => {
      if (window.JapaneseAudio.isPlaylistActive()) {
        window.JapaneseAudio.stopAll();
        return;
      }
      const words = getFilteredWords();
      if (words.length === 0) {
        showToast("当前列表没有可朗读的单词");
        return;
      }
      const startIndex = appState.mode === "list" ? (appState.page - 1) * PAGE_SIZE : 0;
      window.JapaneseAudio.startPlaylist(words, dom.playlistMode.value, startIndex);
    });

    dom.btnAudioStop.addEventListener("click", () => window.JapaneseAudio.stopAll());

    document.querySelectorAll(".speed-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".speed-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        const rate = Number(btn.dataset.rate);
        window.JapaneseAudio.setRate(rate);
        progress.prefs.rate = rate;
        saveProgress();
        showToast(`朗读语速已切换为 ${btn.textContent}`);
      });
    });

    dom.audioEngineSelect.addEventListener("change", () => {
      const eng = dom.audioEngineSelect.value;
      window.JapaneseAudio.setEngine(eng);
      progress.prefs.engine = eng;
      saveProgress();
      const voices = window.JapaneseAudio.getVoices();
      dom.voiceSelect.style.display = eng === "speech" && voices.length > 0 ? "inline-block" : "none";
      if (eng === "speech" && voices.length === 0) {
        showToast("当前浏览器未检测到本地日语语音包，朗读时将自动回退至在线日语发音");
      } else {
        showToast(`发音引擎已切换为：${dom.audioEngineSelect.selectedOptions[0].textContent}`);
      }
    });

    dom.voiceSelect.addEventListener("change", () => {
      window.JapaneseAudio.setVoice(dom.voiceSelect.value);
    });

    // Flashcard events
    dom.flashcardEl.addEventListener("click", (e) => {
      if (e.target.closest("button")) return;
      appState.fcFlipped = !appState.fcFlipped;
      dom.flashcardEl.classList.toggle("flipped", appState.fcFlipped);
    });
    dom.fcPlayWord.addEventListener("click", (e) => {
      e.stopPropagation();
      const w = appState.fcWords[appState.fcIndex];
      if (w) window.JapaneseAudio.playWord(w);
    });
    dom.fcPlayWordBack.addEventListener("click", (e) => {
      e.stopPropagation();
      const w = appState.fcWords[appState.fcIndex];
      if (w) window.JapaneseAudio.playWord(w);
    });
    dom.fcPlayExample.addEventListener("click", (e) => {
      e.stopPropagation();
      const w = appState.fcWords[appState.fcIndex];
      if (w && w.example) window.JapaneseAudio.playExample(w);
    });

    function toggleFcStar(e) {
      e.stopPropagation();
      const w = appState.fcWords[appState.fcIndex];
      if (!w) return;
      if (progress.starred[w.id]) delete progress.starred[w.id];
      else progress.starred[w.id] = true;
      saveProgress();
      renderSidebar();
      renderFlashcard(false);
    }
    dom.fcStarBtn.addEventListener("click", toggleFcStar);
    dom.fcStarBtnBack.addEventListener("click", toggleFcStar);

    dom.btnFcPrev.addEventListener("click", () => {
      appState.fcIndex--;
      appState.fcFlipped = false;
      renderFlashcard(true);
    });
    dom.btnFcNext.addEventListener("click", () => {
      appState.fcIndex++;
      appState.fcFlipped = false;
      renderFlashcard(true);
    });
    dom.btnFcShuffle.addEventListener("click", () => {
      initFlashcards(true);
      showToast("已打乱闪卡顺序");
    });

    document.querySelectorAll(".rate-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const w = appState.fcWords[appState.fcIndex];
        if (!w) return;
        progress.status[w.id] = btn.dataset.status;
        saveProgress();
        renderLevelCards();
        renderSidebar();
        appState.fcIndex++;
        appState.fcFlipped = false;
        renderFlashcard(true);
      });
    });

    // Quiz events
    document.querySelectorAll("[data-quiztype]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("[data-quiztype]").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        appState.quizType = btn.dataset.quiztype;
        startQuiz();
      });
    });
    dom.btnQuizPlayWord.addEventListener("click", () => {
      const q = appState.quizQueue[appState.quizIndex];
      if (q) window.JapaneseAudio.playWord(q);
    });
    dom.btnQuizPlayExample.addEventListener("click", () => {
      const q = appState.quizQueue[appState.quizIndex];
      if (q && q.example) window.JapaneseAudio.playExample(q);
    });
    dom.btnQuizNext.addEventListener("click", () => {
      appState.quizIndex++;
      renderQuizQuestion();
    });
    dom.btnQuizRestart.addEventListener("click", () => startQuiz());
    dom.btnQuizWrongOnly.addEventListener("click", () => startQuiz([...appState.quizWrongList]));

    // Keyboard shortcuts in Flashcard mode
    document.addEventListener("keydown", (e) => {
      if (appState.mode !== "flashcard") return;
      if (document.body.classList.contains("mode-dict")) return;
      if (["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName)) return;
      const w = appState.fcWords[appState.fcIndex];
      if (!w) return;

      if (e.code === "Space") {
        e.preventDefault();
        appState.fcFlipped = !appState.fcFlipped;
        dom.flashcardEl.classList.toggle("flipped", appState.fcFlipped);
      } else if (e.key === "ArrowRight") {
        appState.fcIndex++;
        appState.fcFlipped = false;
        renderFlashcard(true);
      } else if (e.key === "ArrowLeft") {
        appState.fcIndex--;
        appState.fcFlipped = false;
        renderFlashcard(true);
      } else if (e.key.toLowerCase() === "a") {
        window.JapaneseAudio.playWord(w);
      } else if (e.key.toLowerCase() === "s" && w.example) {
        window.JapaneseAudio.playExample(w);
      } else if (e.key === "1") {
        progress.status[w.id] = "review";
        saveProgress();
        renderLevelCards();
        appState.fcIndex++;
        appState.fcFlipped = false;
        renderFlashcard(true);
      } else if (e.key === "2") {
        progress.status[w.id] = "mastered";
        saveProgress();
        renderLevelCards();
        appState.fcIndex++;
        appState.fcFlipped = false;
        renderFlashcard(true);
      }
    });

    // Theme & mobile drawer
    dom.btnThemeToggle.addEventListener("click", () => applyTheme(!document.body.classList.contains("dark")));
    dom.btnMobileMenu.addEventListener("click", openMobileSidebar);
    dom.btnCloseSidebar.addEventListener("click", closeMobileSidebar);
    dom.sidebarBackdrop.addEventListener("click", closeMobileSidebar);
  }

  // ================= Bootstrap =================
  function init() {
    buildIndexes();
    setupAudioCallbacks();
    bindEvents();

    if (progress.prefs.dark) applyTheme(true);
    if (progress.prefs.engine) {
      const validEngines = ["auto", "google", "cn", "speech"];
      const eng = validEngines.includes(progress.prefs.engine) ? progress.prefs.engine : "auto";
      dom.audioEngineSelect.value = eng;
      window.JapaneseAudio.setEngine(eng);
    }
    if (progress.prefs.rate) {
      window.JapaneseAudio.setRate(progress.prefs.rate);
      document.querySelectorAll(".speed-btn").forEach((b) => {
        b.classList.toggle("active", Number(b.dataset.rate) === Number(progress.prefs.rate));
      });
    }

    selectLevel(appState.level, false);
  }

  init();
})();
