/* =========================================================
   Japanese Audio Engine (Multi-Provider TTS + Playlist)
   Supports full Japanese sentences AND standalone words via:
   1. Google Japanese TTS (words + full sentences, high quality)
   2. China Route: Youdao Dict (words) + Baidu Japanese TTS (sentences)
   3. Browser Web Speech API (ja-JP offline/local voices)
   With automatic seamless fallback and local proxy support.
   ========================================================= */

(function () {
  const state = {
    engine: "auto", // 'auto' | 'google' | 'cn' | 'speech'
    rate: 0.95,
    selectedVoiceURI: "",
    jaVoices: [],
    currentAudio: null,
    playToken: 0,
    isPlaying: false,
    playlistActive: false,
    listeners: [],
  };

  const isLocalHttp =
    typeof window !== "undefined" &&
    (window.location.protocol === "http:" || window.location.protocol === "https:") &&
    (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1");

  function rankVoice(v) {
    const name = (v.name || "").toLowerCase();
    if (name.includes("nanami")) return 100;
    if (name.includes("keita")) return 95;
    if (name.includes("google") && (v.lang || "").toLowerCase().startsWith("ja")) return 90;
    if (name.includes("kyoko") || name.includes("o-ren")) return 85;
    if (name.includes("haruka") || name.includes("ayumi") || name.includes("ichiro") || name.includes("sayaka")) return 80;
    if ((v.lang || "").toLowerCase().startsWith("ja")) return 50;
    return 0;
  }

  function refreshVoices() {
    if (!("speechSynthesis" in window)) return [];
    const all = window.speechSynthesis.getVoices() || [];
    const ja = all
      .filter((v) => (v.lang || "").toLowerCase().startsWith("ja"))
      .sort((a, b) => rankVoice(b) - rankVoice(a));
    state.jaVoices = ja;
    if (!state.selectedVoiceURI && ja.length > 0) {
      state.selectedVoiceURI = ja[0].voiceURI;
    }
    return ja;
  }

  if ("speechSynthesis" in window) {
    refreshVoices();
    window.speechSynthesis.onvoiceschanged = () => {
      refreshVoices();
      window.dispatchEvent(new CustomEvent("jlpt-voices-ready", { detail: state.jaVoices }));
    };
  }

  function cleanWordForSpeech(wordObj) {
    const rawWord = (wordObj.word || "").trim();
    const rawKana = (wordObj.kana || "").trim();

    // If word has a collocation like （卵を）割る or （傘を）さす, read the full phrase cleanly
    if (/[（\(][^）\)]*[をがにでへ][^）\)]*[）\)]/.test(rawWord)) {
      return rawWord
        .replace(/[（\(\)）［］\[\]〈〉]/g, "")
        .replace(/する$/, "")
        .replace(/[～〜~]/g, "")
        .trim();
    }

    // Prefer exact kana reading when clean so tricky kanji readings (今日=こんにち, 大家=おおや, 市場=いちば) are 100% accurate
    const cleanKana = rawKana
      .replace(/〈.*?〉/g, "")
      .replace(/（.*?）/g, "")
      .replace(/\(.*?\)/g, "")
      .replace(/［(.*?)］/g, "$1")
      .replace(/\[(.*?)\]/g, "$1")
      .replace(/[～〜~・]/g, "")
      .trim();

    if (cleanKana && !/[\/／\s]/.test(cleanKana) && /^[\u3040-\u30FFー。、！？]+$/.test(cleanKana)) {
      return cleanKana;
    }

    return rawWord
      .replace(/〈.*?〉/g, "")
      .replace(/（する）/g, "")
      .replace(/\(する\)/g, "")
      .replace(/［(.*?)］/g, "$1")
      .replace(/\[(.*?)\]/g, "$1")
      .replace(/[～〜~]/g, "")
      .split(/[\/／]/)[0]
      .trim();
  }

  function splitExampleSegments(exampleText) {
    if (!exampleText) return [];
    let text = exampleText.trim();
    // Strip speaker labels like A「...」 B「...」 or A：「...」 and POS notes
    text = text
      .replace(/[A-CＡ-Ｃ][・･]?[A-CＡ-Ｃ]?[：:]?\s*「/g, "「")
      .replace(/（名）|（ナ形）|\(名\)|\(ナ形\)/g, "")
      .replace(/\s+/g, " ")
      .trim();

    // Split numbered examples ① ② ③
    const parts = text.split(/[①②③④]/).map((s) => s.trim()).filter(Boolean);
    if (parts.length === 0) return [];

    const finalParts = [];
    for (const part of parts) {
      const cleaned = part.replace(/[「」]/g, "").trim();
      if (!cleaned) continue;
      if (cleaned.length <= 95) {
        finalParts.push(cleaned);
      } else {
        const sentences = cleaned.split(/(?<=[。！？])/).map((s) => s.trim()).filter(Boolean);
        finalParts.push(...sentences);
      }
    }
    return finalParts;
  }

  function buildProviderUrl(provider, text) {
    const encoded = encodeURIComponent(text);
    if (isLocalHttp) {
      return `/api/tts?provider=${provider}&text=${encoded}`;
    }
    if (provider === "google") {
      return `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=ja&q=${encoded}`;
    }
    if (provider === "baidu") {
      return `https://fanyi.baidu.com/gettts?lan=jp&text=${encoded}&spd=3&source=web`;
    }
    // youdao (works best for standalone words)
    return `https://dict.youdao.com/dictvoice?le=jap&audio=${encoded}`;
  }

  function stopCurrentOutput() {
    if (state.currentAudio) {
      try {
        state.currentAudio.pause();
        state.currentAudio.removeAttribute("src");
        state.currentAudio.load();
      } catch (_) {}
      state.currentAudio = null;
    }
    if ("speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch (_) {}
    }
  }

  function emitState(info) {
    for (const cb of state.listeners) {
      try { cb(info); } catch (e) { console.error(e); }
    }
  }

  function playUrlAudio(url, token) {
    return new Promise((resolve, reject) => {
      if (token !== state.playToken) return resolve(false);
      const audio = new Audio();
      audio.preload = "auto";
      audio.playbackRate = state.rate;
      if ("preservesPitch" in audio) audio.preservesPitch = true;
      state.currentAudio = audio;

      let settled = false;
      const cleanup = () => {
        clearTimeout(timer);
        audio.oncanplay = null;
        audio.onended = null;
        audio.onerror = null;
      };
      const done = (ok, err) => {
        if (settled) return;
        settled = true;
        cleanup();
        if (state.currentAudio === audio) state.currentAudio = null;
        if (ok) resolve(true);
        else {
          try {
            audio.pause();
            audio.removeAttribute("src");
          } catch (_) {}
          reject(err || new Error("Audio playback failed"));
        }
      };

      const timer = setTimeout(() => {
        done(false, new Error("Audio timeout"));
      }, 6500);

      audio.oncanplay = () => {
        clearTimeout(timer);
        audio.playbackRate = state.rate;
      };
      audio.onended = () => done(true);
      audio.onerror = () => done(false, new Error("Audio network/decode error"));

      audio.src = url;
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === "function") {
        playPromise.catch((e) => done(false, e));
      }
    });
  }

  function speakViaSpeechSynthesis(text, token) {
    return new Promise((resolve, reject) => {
      if (token !== state.playToken) return resolve(false);
      if (!("speechSynthesis" in window)) {
        return reject(new Error("Browser does not support Web Speech API"));
      }
      refreshVoices();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = "ja-JP";
      utter.rate = state.rate;
      const chosen = state.jaVoices.find((v) => v.voiceURI === state.selectedVoiceURI) || state.jaVoices[0];
      if (chosen) utter.voice = chosen;

      let settled = false;
      const done = (ok, err) => {
        if (settled) return;
        settled = true;
        if (ok) resolve(true);
        else reject(err || new Error("SpeechSynthesis failed"));
      };

      utter.onend = () => done(true);
      utter.onerror = (e) => {
        if (e && (e.error === "interrupted" || e.error === "canceled")) done(true);
        else done(false, e);
      };

      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utter);
    });
  }

  // kind: 'word' | 'sentence'
  async function speakSegment(text, kind, token) {
    if (!text || token !== state.playToken) return;
    refreshVoices();
    const hasHighQualityLocal = state.jaVoices.some((v) => rankVoice(v) >= 85);

    // Build ordered provider chain depending on selected engine & kind
    const chain = [];
    if (state.engine === "speech") {
      if (state.jaVoices.length > 0) chain.push("speech");
      chain.push("google", kind === "word" ? "youdao" : "baidu", "baidu");
    } else if (state.engine === "google") {
      chain.push("google", "baidu");
      if (kind === "word") chain.push("youdao");
      if (state.jaVoices.length > 0) chain.push("speech");
    } else if (state.engine === "cn") {
      if (kind === "word") chain.push("youdao", "baidu", "google");
      else chain.push("baidu", "google");
      if (state.jaVoices.length > 0) chain.push("speech");
    } else {
      // 'auto' mode:
      // Prefer neural browser voice (Nanami/Keita/Google JP) if available,
      // otherwise Google TTS (supports both words & full sentences cleanly!),
      // then China fallback (Youdao for word, Baidu for sentence), then local speechSynthesis.
      if (hasHighQualityLocal) chain.push("speech");
      chain.push("google");
      chain.push(kind === "word" ? "youdao" : "baidu");
      if (kind === "word") chain.push("baidu");
      if (!hasHighQualityLocal && state.jaVoices.length > 0) chain.push("speech");
    }

    // Deduplicate while preserving order
    const uniqueChain = [...new Set(chain)];
    let lastError = null;

    for (const provider of uniqueChain) {
      if (token !== state.playToken) return;
      try {
        if (provider === "speech") {
          await speakViaSpeechSynthesis(text, token);
          return;
        }
        const url = buildProviderUrl(provider, text);
        await playUrlAudio(url, token);
        return;
      } catch (err) {
        lastError = err;
      }
    }

    if (token === state.playToken) {
      throw new Error(lastError ? `发音失败（${lastError.message}），请切换其他音源重试` : "暂时无法播放日语发音");
    }
  }

  function delay(ms, token) {
    return new Promise((resolve) => {
      setTimeout(() => resolve(token === state.playToken), ms);
    });
  }

  async function playWord(wordObj, meta = {}) {
    stopAll();
    const token = ++state.playToken;
    state.isPlaying = true;
    const text = cleanWordForSpeech(wordObj);
    emitState({
      playing: true,
      playlist: false,
      wordId: wordObj.id,
      type: "word",
      label: `正在朗读单词：${wordObj.word}${wordObj.kana ? "（" + wordObj.kana + "）" : ""}`,
      ...meta,
    });
    try {
      await speakSegment(text, "word", token);
    } catch (err) {
      if (token === state.playToken) {
        emitState({ playing: false, playlist: false, error: err.message });
      }
      return;
    }
    if (token === state.playToken) {
      state.isPlaying = false;
      emitState({ playing: false, playlist: false, wordId: null, type: null });
    }
  }

  async function playExample(wordObj, meta = {}) {
    if (!wordObj.example) return;
    stopAll();
    const token = ++state.playToken;
    state.isPlaying = true;
    const segments = splitExampleSegments(wordObj.example);
    emitState({
      playing: true,
      playlist: false,
      wordId: wordObj.id,
      type: "example",
      label: `正在朗读例句：${wordObj.word}`,
      ...meta,
    });
    try {
      for (let i = 0; i < segments.length; i++) {
        if (token !== state.playToken) break;
        await speakSegment(segments[i], "sentence", token);
        if (i < segments.length - 1) {
          await delay(300, token);
        }
      }
    } catch (err) {
      if (token === state.playToken) {
        emitState({ playing: false, playlist: false, error: err.message });
      }
      return;
    }
    if (token === state.playToken) {
      state.isPlaying = false;
      emitState({ playing: false, playlist: false, wordId: null, type: null });
    }
  }

  async function startPlaylist(items, mode = "both", startIndex = 0) {
    stopAll();
    if (!items || items.length === 0) return;
    const token = ++state.playToken;
    state.isPlaying = true;
    state.playlistActive = true;

    try {
      for (let i = startIndex; i < items.length; i++) {
        if (token !== state.playToken) break;
        const item = items[i];

        if (mode === "both" || mode === "word") {
          emitState({
            playing: true,
            playlist: true,
            wordId: item.id,
            type: "word",
            index: i,
            total: items.length,
            label: `场景连播 (${i + 1}/${items.length}) · 单词：${item.word}`,
          });
          await speakSegment(cleanWordForSpeech(item), "word", token);
          if (token !== state.playToken) break;
          await delay(400, token);
        }

        if ((mode === "both" || mode === "example") && item.example) {
          emitState({
            playing: true,
            playlist: true,
            wordId: item.id,
            type: "example",
            index: i,
            total: items.length,
            label: `场景连播 (${i + 1}/${items.length}) · 例句：${item.word}`,
          });
          const segments = splitExampleSegments(item.example);
          for (let s = 0; s < segments.length; s++) {
            if (token !== state.playToken) break;
            await speakSegment(segments[s], "sentence", token);
            if (s < segments.length - 1) await delay(260, token);
          }
          if (token !== state.playToken) break;
        }

        await delay(600, token);
      }
    } catch (err) {
      if (token === state.playToken) {
        state.isPlaying = false;
        state.playlistActive = false;
        emitState({ playing: false, playlist: false, error: err.message });
      }
      return;
    }

    if (token === state.playToken) {
      state.isPlaying = false;
      state.playlistActive = false;
      emitState({ playing: false, playlist: false, wordId: null, type: null, finished: true });
    }
  }

  function stopAll() {
    state.playToken++;
    state.isPlaying = false;
    state.playlistActive = false;
    stopCurrentOutput();
    emitState({ playing: false, playlist: false, wordId: null, type: null });
  }

  async function speakText(text, kind = "sentence") {
    stopAll();
    const token = ++state.playToken;
    state.isPlaying = true;
    try {
      await speakSegment(text, kind, token);
      if (token === state.playToken) {
        state.isPlaying = false;
        return true;
      }
      return false;
    } catch (err) {
      if (token === state.playToken) {
        state.isPlaying = false;
        emitState({ playing: false, playlist: false, error: err.message });
      }
      return false;
    }
  }

  window.JapaneseAudio = {
    playWord,
    playExample,
    startPlaylist,
    speakText,
    stopAll,
    setRate(rate) {
      state.rate = Number(rate) || 0.95;
    },
    setEngine(engine) {
      // Migrate legacy saved 'youdao' setting gracefully
      state.engine = engine === "youdao" ? "cn" : (engine || "auto");
    },
    setVoice(uri) {
      state.selectedVoiceURI = uri || "";
    },
    getVoices: refreshVoices,
    isPlaylistActive() {
      return state.playlistActive;
    },
    onStateChange(cb) {
      if (typeof cb === "function") state.listeners.push(cb);
    },
  };
})();
