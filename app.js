(() => {
  'use strict';

  // ---------- State ----------
  const state = {
    allQuestions: [],
    questions: [],        // current session questions
    filteredByTest: [],   // questions for selected test
    selectedTestKey: null, // "t{test}-m{model}" or "all"
    mode: 'learn',        // learn | test | flash
    index: 0,
    answers: {},          // qid -> { choice, correct, graded, at } (last attempt summary, compat)
    hiddenAnswers: new Set(), // qids whose saved answers are hidden for retaking (history stays)
    shuffleOptions: false,    // shuffle displayed options per question in each session
    reviews: {},          // legacy compat (migrated into mistakes/attempts)
    mistakes: {},         // qid -> { inMistakes, reasons:{wrong,unsure,manual}, addedAt, lastAt }
    attemptsByQid: {},    // qid -> [ {attempt, qid, testKey, questionNumber, choice, correct, at, durationMs, mode, sessionId} ]
    session: null,        // { id, mode, questionIds, index, startedAt, finished, durationSec, remainingSec }
    timerId: null,
    lastSavedAt: null,
    selectedMistakeIds: {}, // qid -> true (manual selection in mistakes page)
    sectionMap: null,       // additive overlay: test_number + form question number -> section/kind/passage flag
    idAliases: {},          // additive: old v11 new-s89 ids -> current ids (progress migration)
    userAnswers: {},        // qid -> { choice, at, source:'من المستخدم' } (device-only, additive)
    blankReopenQids: new Set(), // questions reopened from review/mistakes: show blank, keep attempts
    updateWorker: null,     // waiting service worker, if any
    reloading: false,       // avoid double reload during update
    speechText: null,       // speech-only diacritized overlay (displayed texts unchanged)
    speechTextPromise: null,
    tts: { voices: [], arabicVoices: [], selected: null, auto: false, supported: false,
           mode: 'site', voiceKey: 'site', edgeVoice: 'site', rate: '+0%', edgeAvailable: false,
           readMode: 'full', textStyle: 'clear', repeat: 1,
           audio: null, playbackRate: 1.4, reqSeq: 0, fetchController: null,
           engineModule: null, engineReady: false, engineReadyKey: null, engineFailed: false, preloading: false,
           objectUrl: null, playback: null, lastText: '', lastQid: null, isPlaying: false,
           prefetchControllers: new Map(), autoSpeakTimer: null, warmTimer: null },
  };

  const els = {
    testsList: document.getElementById('testsList'),
    continueBtn: document.getElementById('continueBtn'),
    reviewPageBtn: document.getElementById('reviewPageBtn'),
    noAnswerBtn: document.getElementById('noAnswerBtn'),
    noAnswerBtnCount: document.getElementById('noAnswerBtnCount'),
    noAnswerPanel: document.getElementById('noAnswerPanel'),
    noAnswerList: document.getElementById('noAnswerList'),
    noAnswerCloseBtn: document.getElementById('noAnswerCloseBtn'),
    userAnswersExportBtn: document.getElementById('userAnswersExportBtn'),
    userAnswersImportBtn: document.getElementById('userAnswersImportBtn'),
    userAnswersInput: document.getElementById('userAnswersInput'),
    updateBar: document.getElementById('updateBar'),
    updateBtn: document.getElementById('updateBtn'),
    refreshBtn: document.getElementById('refreshBtn'),
    backupBtn: document.getElementById('backupBtn'),
    restoreBtn: document.getElementById('restoreBtn'),
    restoreInput: document.getElementById('restoreInput'),
    saveStatus: document.getElementById('saveStatus'),
    pageTitle: document.getElementById('pageTitle'),
    pageSubtitle: document.getElementById('pageSubtitle'),
    globalProgressPill: document.getElementById('globalProgressPill'),
    statTotal: document.getElementById('statTotal'),
    statAnswered: document.getElementById('statAnswered'),
    statCorrect: document.getElementById('statCorrect'),
    statNoAnswer: document.getElementById('statNoAnswer'),
    statNoAnswerBreakdown: document.getElementById('statNoAnswerBreakdown'),
    unconfirmedBreakdownGrid: document.getElementById('unconfirmedBreakdownGrid'),
    modeSwitch: document.getElementById('modeSwitch'),
    emptyState: document.getElementById('emptyState'),
    questionView: document.getElementById('questionView'),
    resultView: document.getElementById('resultView'),
    qTestModel: document.getElementById('qTestModel'),
    qSection: document.getElementById('qSection'),
    qType: document.getElementById('qType'),
    qUserAnswerBadge: document.getElementById('qUserAnswerBadge'),
    setCorrectBtn: document.getElementById('setCorrectBtn'),
    userAnswerPicker: document.getElementById('userAnswerPicker'),
    qNoAnswerBadge: document.getElementById('qNoAnswerBadge'),
    qUnconfirmedAnswerBadge: document.getElementById('qUnconfirmedAnswerBadge'),
    qCounter: document.getElementById('qCounter'),
    timer: document.getElementById('timer'),
    progressBar: document.getElementById('progressBar'),
    passageBox: document.getElementById('passageBox'),
    questionText: document.getElementById('questionText'),
    optionsList: document.getElementById('optionsList'),
    feedbackBox: document.getElementById('feedbackBox'),
    prevBtn: document.getElementById('prevBtn'),
    nextBtn: document.getElementById('nextBtn'),
    revealBtn: document.getElementById('revealBtn'),
    speakBtn: document.getElementById('speakBtn'),
    speakPassageBtn: document.getElementById('speakPassageBtn'),
    autoSpeakToggle: document.getElementById('autoSpeakToggle'),
    ttsVoiceSelect: document.getElementById('ttsVoiceSelect'),
    ttsReadModeSelect: document.getElementById('ttsReadModeSelect'),
    ttsTextStyleSelect: document.getElementById('ttsTextStyleSelect'),
    ttsRepeatSelect: document.getElementById('ttsRepeatSelect'),
    ttsRateRange: document.getElementById('ttsRateRange'),
    ttsRateLabel: document.getElementById('ttsRateLabel'),
    ttsVoiceStatus: document.getElementById('ttsVoiceStatus'),
    unsureBtn: document.getElementById('unsureBtn'),
    markReviewBtn: document.getElementById('markReviewBtn'),
    removeReviewBtn: document.getElementById('removeReviewBtn'),
    reviewBadge: document.getElementById('reviewBadge'),
    reviewPanel: document.getElementById('reviewPanel'),
    reviewCountInfo: document.getElementById('reviewCountInfo'),
    reviewStats: document.getElementById('reviewStats'),
    reviewFilterReason: document.getElementById('reviewFilterReason'),
    reviewFilterTest: document.getElementById('reviewFilterTest'),
    reviewFilterType: document.getElementById('reviewFilterType'),
    reviewFilterWrongCount: document.getElementById('reviewFilterWrongCount'),
    reviewFilterLastResult: document.getElementById('reviewFilterLastResult'),
    reviewOrder: document.getElementById('reviewOrder'),
    reviewSelectAllBtn: document.getElementById('reviewSelectAllBtn'),
    reviewSelectNoneBtn: document.getElementById('reviewSelectNoneBtn'),
    reviewSelectWrongAnyBtn: document.getElementById('reviewSelectWrongAnyBtn'),
    reviewSelectLastWrongBtn: document.getElementById('reviewSelectLastWrongBtn'),
    reviewSelectWrongGt1Btn: document.getElementById('reviewSelectWrongGt1Btn'),
    startReviewSessionBtn: document.getElementById('startReviewSessionBtn'),
    reviewList: document.getElementById('reviewList'),
    questionListPanel: document.getElementById('questionListPanel'),
    endSessionBtn: document.getElementById('endSessionBtn'),
    resultTitle: document.getElementById('resultTitle'),
    resultSummary: document.getElementById('resultSummary'),
    resultGrid: document.getElementById('resultGrid'),
    reviewWrongBtn: document.getElementById('reviewWrongBtn'),
    backHomeBtn: document.getElementById('backHomeBtn'),
    questionList: document.getElementById('questionList'),
    selectedTestInfo: document.getElementById('selectedTestInfo'),
    retakeTestBtn: document.getElementById('retakeTestBtn'),
    clearTestBtn: document.getElementById('clearTestBtn'),
    unhideTestBtn: document.getElementById('unhideTestBtn'),
    testAnswerState: document.getElementById('testAnswerState'),
    retakeResultBtn: document.getElementById('retakeResultBtn'),
    shuffleOptionsToggle: document.getElementById('shuffleOptionsToggle'),
    hideAllAnswersBtn: document.getElementById('hideAllAnswersBtn'),
    clearAllAnswersBtn: document.getElementById('clearAllAnswersBtn'),
    unhideAllAnswersBtn: document.getElementById('unhideAllAnswersBtn'),
  };

  // ---------- Utils ----------
  function esc(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
  function uid(q) {
    if (q.id) return String(q.id);
    return `t${q.test_number ?? 'x'}-m${q.model_number ?? 'x'}-q${q.question_number ?? 'x'}-${hash(q.question || '')}`;
  }
  function hash(str) {
    let h = 0;
    for (let i = 0; i < str.length; i++) { h = ((h << 5) - h) + str.charCodeAt(i); h |= 0; }
    return Math.abs(h).toString(36);
  }
  // Hidden answers: keep saved answers/attempts, but treat them as blank for retaking.
  function isAnswerHidden(qid) {
    return !!(state.hiddenAnswers && state.hiddenAnswers.has(qid));
  }
  function activeAnswer(qid) {
    return isAnswerHidden(qid) ? null : state.answers[qid];
  }
  // Option shuffle: deterministic per question+session; skipped when options refer to order.
  const UNSAFE_SHUFFLE_RE = /(?:ما\s*سبق|أعلاه|اعلاه|أعلاها|جميع\s*ما\s*سبق|كل\s*ما\s*سبق|الخيار\s*[أ-د]|الخيارين|كلا\s*الخيار|كلاهما|كليهما)/;
  function isShuffleSafe(q) {
    if (!q || !Array.isArray(q.options) || q.options.length < 2) return false;
    return !q.options.some(o => UNSAFE_SHUFFLE_RE.test(String((o && o.text) || '')));
  }
  function seededShuffle(arr, seedStr) {
    let seed = 2166136261;
    for (let i = 0; i < seedStr.length; i++) {
      seed ^= seedStr.charCodeAt(i);
      seed = Math.imul(seed, 16777619);
    }
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const j = seed % (i + 1);
      const tmp = out[i]; out[i] = out[j]; out[j] = tmp;
    }
    // Always visibly change the order when shuffling is enabled.
    if (out.length > 1 && out.every((o, i) => o.label === arr[i].label)) out.push(out.shift());
    return out;
  }
  function displayOptions(q) {
    const opts = (q && Array.isArray(q.options)) ? q.options : [];
    if (!state.shuffleOptions || !isShuffleSafe(q)) return opts;
    const seed = `${q._id || ''}|${state.session?.id || ''}|${state.session?.startedAt || ''}`;
    return seededShuffle(opts, seed);
  }
  function hasCorrect(q) {
    return q && typeof q.correct_answer === 'string' && q.correct_answer.trim() !== '' && !q.needs_review_for_answer;
  }
  function unconfirmedSourceName(q) {
    if (!q) return '';
    const st = Number(q._answerStatus);
    const src = q._answerSource || '';
    const conf = q._answerConfidence || '';
    if (st === 7 || src === 'AI') return conf ? `AI (ثقة ${conf})` : 'AI (ثقة غير محددة)';
    if (st === 1) return 'أزرق سماوي من إيهاب';
    if (st === 2) return 'أخضر من إيهاب';
    if (st === 4) return 'خط تحت الجواب من إيهاب';
    if (st === 6) return 'لون غير محدد من إيهاب';
    if (src === 'إيهاب') return q._answerStatusLabel ? `إيهاب (${q._answerStatusLabel})` : 'إيهاب';
    return q._answerStatusLabel || src || 'المصدر';
  }
  function optionTextByLabel(q, label) {
    const opt = (q && q.options ? q.options : []).find(o => o.label === label);
    return opt ? opt.text : '';
  }
  function unconfirmedSourceNoteHtml(q) {
    const note = (q && (q._sourceNote || q._answerNote)) || '';
    return note ? ` <span class="muted">(${esc(note)})</span>` : '';
  }
  function unconfirmedDetailsHtml(q, prefix) {
    if (!q || !q._sourceUnconfirmedLabel) return '';
    const label = q._sourceUnconfirmedLabel;
    const text = optionTextByLabel(q, label);
    const head = prefix || 'جواب غير مؤكد';
    return `<strong>${esc(head)} — ${esc(unconfirmedSourceName(q))}:</strong> ${esc(label)}${text ? ' — ' + esc(text) : ''}${unconfirmedSourceNoteHtml(q)}`;
  }
  const UNCONFIRMED_TYPES = [
    { key: 'blue', label: 'أزرق سماوي من إيهاب', short: 'أزرق', cls: 'unconfirm-blue' },
    { key: 'green', label: 'أخضر من إيهاب', short: 'أخضر', cls: 'unconfirm-green' },
    { key: 'underline', label: 'خط تحت الجواب من إيهاب', short: 'خط تحت الجواب', cls: 'unconfirm-underline' },
    { key: 'unspecified', label: 'لون غير محدد من إيهاب', short: 'لون غير محدد', cls: 'unconfirm-unspecified' },
    { key: 'ai', label: 'AI غير مضمون', short: 'AI', cls: 'unconfirm-ai' },
    { key: 'none', label: 'بدون جواب في المصدر', short: 'بدون جواب', cls: 'unconfirm-none' },
    { key: 'other', label: 'غير مؤكد (مصدر آخر)', short: 'آخر', cls: 'unconfirm-other' },
  ];
  function unconfirmedTypeKey(q) {
    if (!q || q._hasAnswer) return null;
    const st = Number(q._answerStatus);
    if (st === 7) return 'ai';
    if (st === 1) return 'blue';
    if (st === 2) return 'green';
    if (st === 4) return 'underline';
    if (st === 6) return 'unspecified';
    if (st === 5) return 'none';
    if (q._sourceUnconfirmedLabel) return 'other';
    return 'none';
  }
  function unconfirmedBreakdown(questions) {
    const counts = {};
    let confirmed = 0;
    let total = 0;
    for (const q of (questions || [])) {
      total++;
      if (q && q._hasAnswer) { confirmed++; continue; }
      const k = unconfirmedTypeKey(q) || 'none';
      counts[k] = (counts[k] || 0) + 1;
    }
    return { total, confirmed, unconfirmed: total - confirmed, counts };
  }
  function aiConfidenceCounts(questions) {
    const c = { high: 0, medium: 0, low: 0, unknown: 0 };
    for (const q of (questions || [])) {
      if (unconfirmedTypeKey(q) !== 'ai') continue;
      const conf = q._answerConfidence;
      if (conf === 'عالية') c.high++;
      else if (conf === 'متوسطة') c.medium++;
      else if (conf === 'ضعيفة') c.low++;
      else c.unknown++;
    }
    return c;
  }
  function typeBreakdownChipsHtml(counts, opts) {
    const compact = !!(opts && opts.compact);
    const showZero = !!(opts && opts.showZero);
    const parts = [];
    for (const def of UNCONFIRMED_TYPES) {
      const n = (counts && counts[def.key]) || 0;
      if (def.key === 'other' && !n) continue;
      if (!n && !showZero) continue;
      const label = compact ? def.short : def.label;
      parts.push(`<span class="type-chip ${def.cls}">${esc(label)}: <strong>${n}</strong></span>`);
    }
    return parts.join('');
  }
  function renderUnconfirmedBreakdown(visible, breakdown) {
    if (!els.unconfirmedBreakdownGrid) return;
    const questions = visible || visibleQuestions();
    const b = breakdown || unconfirmedBreakdown(questions);
    const counts = b.counts || {};
    const aiConf = aiConfidenceCounts(questions);
    const parts = [];
    parts.push(`<div class="breakdown-item breakdown-confirmed">
      <span class="breakdown-name">مؤكد (أصفر)</span>
      <strong class="breakdown-count" data-breakdown-count="confirmed">${b.confirmed}</strong>
      <span class="breakdown-note">يُصحح آليًا</span>
    </div>`);
    parts.push(`<div class="breakdown-item breakdown-unconfirmed-total">
      <span class="breakdown-name">غير مؤكد (الإجمالي)</span>
      <strong class="breakdown-count" data-breakdown-count="unconfirmed">${b.unconfirmed}</strong>
      <span class="breakdown-note">${b.unconfirmed - (counts.none || 0)} له جواب غير مؤكد + ${counts.none || 0} بدون جواب</span>
    </div>`);
    for (const def of UNCONFIRMED_TYPES) {
      const n = counts[def.key] || 0;
      if (def.key === 'other' && !n) continue;
      const note = def.key === 'none'
        ? 'لا توجد إجابة في المصدر'
        : (def.key === 'ai'
          ? `ثقة: عالية ${aiConf.high} · متوسطة ${aiConf.medium} · ضعيفة ${aiConf.low} · غير محددة ${aiConf.unknown}`
          : 'غير معتمد للتصحيح');
      parts.push(`<div class="breakdown-item ${def.cls}">
        <span class="breakdown-name">غير مؤكد — ${esc(def.label)}</span>
        <strong class="breakdown-count" data-breakdown-count="${def.key}">${n}</strong>
        <span class="breakdown-note">${esc(note)}</span>
      </div>`);
    }
    els.unconfirmedBreakdownGrid.innerHTML = parts.join('');
  }
  function isNewSet(q) {
    return !!(q && q._set === 'new');
  }
  function normalizeQuestion(raw) {
    const q = { ...raw };
    q._id = uid(q);
    q._set = (raw.set === 'new' || String(q._id).startsWith('new-')) ? 'new' : 'old';
    q.type = q.type || 'غير مصنف';
    q.options = Array.isArray(q.options) ? q.options.map(o => ({
      label: String(o.label ?? '').trim(),
      text: String(o.text ?? '').trim(),
    })).filter(o => o.label && o.text) : [];
    // normalize correct answer: keep as-is label if present
    if (q.correct_answer === undefined) q.correct_answer = null;
    if (q.correct_answer === '') q.correct_answer = null;
    // Snapshot the source answer once so the additive overlay can be re-applied safely.
    q._sourceCorrectAnswer = (typeof q.correct_answer === 'string' && q.correct_answer.trim() !== '') ? q.correct_answer.trim() : null;
    q._sourceNeedsReview = !!raw.needs_review_for_answer;
    // Unconfirmed source answers (Ehab colors or AI) stay separate from confirmed answers.
    const hasUnconfirmedSource = raw.has_confirmed_answer === false || q._sourceNeedsReview;
    q._sourceUnconfirmedLabel = (hasUnconfirmedSource && typeof raw.source_answer_label === 'string' && raw.source_answer_label.trim())
      ? raw.source_answer_label.trim() : null;
    q._sourceUnconfirmedAnswer = (hasUnconfirmedSource && typeof raw.source_answer === 'string' && raw.source_answer.trim())
      ? raw.source_answer.trim() : null;
    q._answerStatus = (raw.answer_status != null ? Number(raw.answer_status) : null);
    q._answerStatusLabel = raw.answer_status_label || null;
    q._answerSource = raw.answer_source || null;
    q._answerConfidence = raw.answer_confidence || null;
    q._sourceNote = raw.source_note || null;
    q._answerNote = raw.answer_note || null;
    // treat as no-answer when null / needs review (unconfirmed answers are not auto-graded)
    q._hasAnswer = q._sourceCorrectAnswer !== null && !q._sourceNeedsReview;
    // derive test/model labels
    q._test = q.test_number ?? null;
    q._model = q.model_number ?? null;
    q.model_range = q.model_range ?? null;
    if (q._set === 'new') {
      q.batch_key = q.batch_key || 'new-b1';
      q.batch_label = q.batch_label || 'أسئلة جديدة';
      q.batch_index = Number(q.batch_index ?? 1) || 1;
      q.global_order = Number(q.global_order ?? 0) || 0;
      q.section_name = q.section_name || '';
    }
    return q;
  }
  function testKey(q) {
    if (isNewSet(q)) return q.batch_key || 'new-b1';
    const range = q.model_range || q._model_range;
    if (q._model != null) return `t${q._test ?? 'x'}-m${q._model}`;
    if (range) return `t${q._test ?? 'x'}-r${range}`;
    return `t${q._test ?? 'x'}-m${q._model ?? 'x'}`;
  }
  function testLabel(qOrKey, qObj) {
    if (typeof qOrKey === 'string') {
      if (qOrKey.startsWith('new-b')) {
        const found = (state.allQuestions || []).find(x => isNewSet(x) && (x.batch_key || 'new-b1') === qOrKey);
        if (found && found.batch_label) return found.batch_label;
        return 'أسئلة جديدة';
      }
      const mr = qOrKey.match(/^t(.+)-m(.+)$/);
      if (mr) {
        const t = mr[1] === 'x' ? '؟' : mr[1];
        const mo = mr[2] === 'x' ? '؟' : mr[2];
        if (qObj && qObj.model_range) return `اختبار ${t} — نماذج ${qObj.model_range}`;
        return `اختبار ${t} — نموذج ${mo}`;
      }
      const rr = qOrKey.match(/^t(.+)-r(.+)$/);
      if (rr) return `اختبار ${rr[1]} — نماذج ${rr[2]}`;
      return 'اختبار';
    }
    if (isNewSet(qOrKey)) return qOrKey.batch_label || 'أسئلة جديدة';
    const t = qOrKey._test ?? '؟';
    if (qOrKey._model != null) return `اختبار ${t} — نموذج ${qOrKey._model}`;
    if (qOrKey.model_range) return `اختبار ${t} — نماذج ${qOrKey.model_range}`;
    return `اختبار ${t}`;
  }
  // ---------- Section overlay (data/sections_map.json, additive) ----------
  const REMOVED_SECTIONS = new Set([
    103,104,105,106,107,108,109,110,111,112,113,114,115,116,117,118,119,120,
    121,122,123,124,125,126,127,128,129,130,131,132,133,134,135,136,137,138,149
  ]);
  const USER_ANSWERS_KEY = 'qudurat_user_answers_v1';
  const USER_ANSWERS_ALIAS_KEY = 'qudurat_user_answers_alias_v12';
  const ID_ALIAS_VERSION = 'v12';

  function sectionMapKey(q) {
    if (q.test_number === 16) return String(q.model_number) + '-' + String(q.question_number);
    return String(q.source_question_number);
  }
  function sectionInfo(q) {
    if (!state.sectionMap || !q) return null;
    const t = (state.sectionMap.tests || []).find(x => x.test_number === q.test_number);
    if (!t || !t.questions) return null;
    return t.questions[sectionMapKey(q)] || null;
  }
  function isUncertainSection(q) {
    const info = q && q._sectionInfo;
    return !info || info.uncertain === true || info.section === null || info.section === undefined;
  }
  function sectionNumber(q) {
    return isUncertainSection(q) ? null : Number(q._sectionInfo.section);
  }
  function aliasQid(id) {
    const aliases = state.idAliases || {};
    return Object.prototype.hasOwnProperty.call(aliases, id) ? aliases[id] : id;
  }
  function remapKeyedObject(obj) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return obj;
    const out = {};
    for (const [oldId, val] of Object.entries(obj)) {
      const newId = aliasQid(oldId);
      if (!Object.prototype.hasOwnProperty.call(out, newId)) {
        out[newId] = val;
      } else if (Array.isArray(out[newId]) && Array.isArray(val)) {
        out[newId] = out[newId].concat(val);
      }
    }
    return out;
  }
  function remapProgressAliases(p) {
    if (!p || typeof p !== 'object') return p;
    if (p.id_alias_version === ID_ALIAS_VERSION) return p;
    if (!state.idAliases || !Object.keys(state.idAliases).length) return p;
    const out = { ...p };
    for (const field of ['answers', 'mistakes', 'attemptsByQid', 'reviews', 'userAnswers']) {
      if (out[field] && typeof out[field] === 'object') {
        const remapped = remapKeyedObject(out[field]);
        if (field === 'mistakes') {
          for (const [id, m] of Object.entries(remapped)) if (m && typeof m === 'object') m.qid = id;
        }
        if (field === 'attemptsByQid') {
          for (const [id, arr] of Object.entries(remapped)) {
            if (Array.isArray(arr)) arr.forEach(a => { if (a && typeof a === 'object') a.qid = id; });
          }
        }
        out[field] = remapped;
      }
    }
    if (Array.isArray(out.hidden_answers)) {
      out.hidden_answers = out.hidden_answers.map(aliasQid);
    }
    if (out.last_position && Array.isArray(out.last_position.questionIds)) {
      out.last_position = { ...out.last_position, questionIds: out.last_position.questionIds.map(aliasQid) };
    }
    out.id_alias_version = ID_ALIAS_VERSION;
    return out;
  }
  function loadUserAnswers() {
    try {
      const raw = localStorage.getItem(USER_ANSWERS_KEY);
      const parsed = raw ? (JSON.parse(raw) || {}) : {};
      const marked = localStorage.getItem(USER_ANSWERS_ALIAS_KEY) === ID_ALIAS_VERSION;
      if (!marked && state.idAliases && Object.keys(state.idAliases).length) {
        state.userAnswers = remapKeyedObject(parsed);
        try {
          localStorage.setItem(USER_ANSWERS_KEY, JSON.stringify(state.userAnswers));
          localStorage.setItem(USER_ANSWERS_ALIAS_KEY, ID_ALIAS_VERSION);
        } catch (e2) { /* keep in-memory migration */ }
      } else {
        state.userAnswers = parsed;
      }
    } catch (e) { state.userAnswers = {}; }
  }
  function saveUserAnswers() {
    try { localStorage.setItem(USER_ANSWERS_KEY, JSON.stringify(state.userAnswers)); } catch (e) { console.warn('user answers save failed', e); }
  }
  function applySectionOverlay() {
    for (const q of state.allQuestions) {
      if (isNewSet(q)) {
        // New set: names come from the source, no section numbers or kinds are guessed.
        q._sectionInfo = null;
        q._kind = q.type || 'غير مصنف';
        q._showPassage = !!q.passage;
        q._sectionUncertain = !q.section_name;
      } else {
        const info = sectionInfo(q);
        q._sectionInfo = info;
        q._kind = (info && info.kind) || q.type || 'غير مصنف';
        q._showPassage = !!(info && info.show_passage === true);
        q._sectionUncertain = isUncertainSection(q);
      }
      const sourceConfirmed = !!q._sourceCorrectAnswer && !q._sourceNeedsReview;
      q._hasConfirmedAnswer = sourceConfirmed;
      if (sourceConfirmed) q._sourceUnconfirmedLabel = null;
      const ua = state.userAnswers[q._id];
      q._userAnswer = null;
      q.correct_answer = sourceConfirmed ? q._sourceCorrectAnswer : null;
      q.needs_review_for_answer = !sourceConfirmed;
      // Only fill in-memory answer when the source has no confirmed answer.
      if (!sourceConfirmed && ua && ua.choice) {
        const choice = String(ua.choice).trim();
        if (!q.options.length || q.options.some(o => o.label === choice)) {
          q.correct_answer = choice;
          q._userAnswer = 'من المستخدم';
          q.needs_review_for_answer = false;
        }
      }
      q._hasAnswer = typeof q.correct_answer === 'string' && q.correct_answer.trim() !== '' && !q.needs_review_for_answer;
    }
  }
  async function loadSectionMap() {
    const sources = ['./sections_map.json', './data/sections_map.json', '/data/sections_map.json'];
    for (const src of sources) {
      try {
        const res = await fetch(src, { cache: 'default' });
        if (!res.ok) continue;
        const data = await res.json();
        if (data && Array.isArray(data.tests) && data.tests.length) {
          state.sectionMap = data;
          return;
        }
      } catch (e) { /* try next */ }
    }
    state.sectionMap = null;
  }
  function sectionLabel(q) {
    if (isNewSet(q)) return (q && q.section_name) ? q.section_name : 'القسم غير محدد';
    const n = sectionNumber(q);
    return n == null ? 'القسم غير محدد' : `القسم ${n}`;
  }

  // Sections outside "الأكثر تكراراً" stay in the files but are hidden from
  // every UI path. Nothing is deleted from questions.json / progress.
  function isHiddenQuestion(q) {
    if (!q) return false;
    if (isNewSet(q)) return false; // new set is always visible below the old kept questions
    const sec = sectionNumber(q);
    if (sec != null) return REMOVED_SECTIONS.has(sec);
    // Test 15 is fully uncertain in the map; keep the earlier browsing boundary:
    // its last 6 questions belong to the hidden section 149.
    if (q.test_number === 15 && Number(q.question_number) >= 61) return true;
    return false;
  }
  function visibleQuestions() {
    return state.allQuestions.filter(q => !isHiddenQuestion(q));
  }

  function fmtTime(sec) {
    sec = Math.max(0, Math.floor(sec));
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }
  function nowIso() { return new Date().toISOString(); }
  function newSessionId() { return 's_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2,8); }
  function modeLabel(m) { return ({learn:'تعلم', test:'اختبار', flash:'فلاش', review:'مراجعة', mistakes:'أخطاء'})[m] || (m||'—'); }
  function fmtDt(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '—';
    return d.toLocaleString('ar-SA', { year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit' });
  }

  // ---------- Attempts / Mistakes logic ----------
  function ensureMistake(qid) {
    if (!state.mistakes[qid]) {
      state.mistakes[qid] = { qid, inMistakes: false, reasons: { wrong:false, unsure:false, manual:false }, addedAt: null, lastAt: null };
    }
    const m = state.mistakes[qid];
    if (!m.reasons) m.reasons = { wrong:false, unsure:false, manual:false };
    return m;
  }

  function ensureAttempts(qid) {
    if (!Array.isArray(state.attemptsByQid[qid])) state.attemptsByQid[qid] = [];
    return state.attemptsByQid[qid];
  }

  function getQuestionAttempts(qid) {
    return ensureAttempts(qid);
  }

  function getAttemptStats(qid) {
    const arr = getQuestionAttempts(qid);
    let correct = 0, wrong = 0, ungraded = 0;
    for (const a of arr) {
      if (a.correct === true) correct++;
      else if (a.correct === false) wrong++;
      else ungraded++;
    }
    return {
      total: arr.length,
      correct,
      wrong,
      ungraded,
      first: arr[0] || null,
      last: arr[arr.length - 1] || null,
      lastAt: arr.length ? (arr[arr.length - 1].at || null) : null,
    };
  }

  function resultIcon(v) {
    if (v === true) return '✓';
    if (v === false) return '✗';
    return '•';
  }

  function resultSeq(arr, limit = 12) {
    const a = Array.isArray(arr) ? arr : [];
    const tail = a.slice(-limit);
    return tail.map(x => resultIcon(x.correct)).join(' ');
  }

  function normalizeAttempt(raw, qid, fallbackN) {
    const a = { ...(raw || {}) };
    a.qid = String(a.qid || qid);
    a.n = Number(a.n || a.attempt || fallbackN || 0) || fallbackN || 0;
    a.choice = (a.choice == null ? null : String(a.choice));
    a.correct = (a.correct === true || a.correct === false) ? a.correct : (a.result === 'correct' ? true : (a.result === 'wrong' ? false : null));
    a.at = a.at || a.date || a.timestamp || null;
    a.durationMs = (typeof a.durationMs === 'number' ? a.durationMs : (typeof a.duration_ms === 'number' ? a.duration_ms : null));
    a.mode = a.mode || a.sessionMode || null;
    a.sessionId = a.sessionId || a.session_id || null;
    a.testKey = a.testKey || a.test_key || null;
    a.questionNumber = (a.questionNumber ?? a.question_number ?? null);
    return a;
  }

  function sortAttempts(arr) {
    return arr.sort((a,b) => {
      const ta = Date.parse(a.at || 0) || 0;
      const tb = Date.parse(b.at || 0) || 0;
      if (ta !== tb) return ta - tb;
      return (Number(a.n||0) - Number(b.n||0));
    });
  }

  function migrateProgressData(p) {
    if (!p || typeof p !== 'object') return p;
    const out = { ...p };
    out.answers = (out.answers && typeof out.answers === 'object') ? { ...out.answers } : {};
    out.mistakes = (out.mistakes && typeof out.mistakes === 'object') ? { ...out.mistakes } : {};
    out.attemptsByQid = (out.attemptsByQid && typeof out.attemptsByQid === 'object') ? { ...out.attemptsByQid } : {};
    out.reviews = (out.reviews && typeof out.reviews === 'object') ? { ...out.reviews } : {};
    out.hidden_answers = Array.isArray(out.hidden_answers) ? out.hidden_answers.filter(x => typeof x === 'string') : [];

    // normalize existing attempts
    for (const [qid, arr] of Object.entries(out.attemptsByQid)) {
      const list = Array.isArray(arr) ? arr.map((a,i)=>normalizeAttempt(a,qid,i+1)) : [];
      sortAttempts(list);
      list.forEach((a,i)=>{ a.n = i+1; a.qid = qid; });
      out.attemptsByQid[qid] = list;
    }

    // migrate legacy reviews -> mistakes + attempts (without deleting legacy)
    for (const [qid, rev] of Object.entries(out.reviews)) {
      if (!rev || typeof rev !== 'object') continue;
      const m = out.mistakes[qid] || { qid, inMistakes:false, reasons:{wrong:false,unsure:false,manual:false}, addedAt:null, lastAt:null };
      m.reasons = m.reasons || {wrong:false,unsure:false,manual:false};
      if (rev.reasons?.wrong) m.reasons.wrong = true;
      if (rev.reasons?.unsure) m.reasons.unsure = true;
      if (rev.reasons?.manual) m.reasons.manual = true;
      if (rev.inReview) m.inMistakes = true;
      if (Number(rev.wrongCount || 0) > 0) { m.reasons.wrong = true; m.inMistakes = true; }
      if (!m.addedAt && rev.addedAt) m.addedAt = rev.addedAt;
      if (!m.lastAt && rev.lastAt) m.lastAt = rev.lastAt;
      out.mistakes[qid] = m;

      // reconstruct attempts from review history if missing
      const existing = Array.isArray(out.attemptsByQid[qid]) ? out.attemptsByQid[qid] : [];
      if (existing.length === 0 && Array.isArray(rev.history)) {
        const ans = rev.history.filter(h => h && h.action === 'answer');
        const list = ans.map((h, i) => normalizeAttempt({
          qid,
          n: i+1,
          choice: h.choice ?? null,
          correct: h.result === 'correct' ? true : (h.result === 'wrong' ? false : null),
          at: h.at || null,
          durationMs: (typeof h.durationMs === 'number' ? h.durationMs : null),
          mode: h.mode || null,
          sessionId: h.sessionId || null,
        }, qid, i+1));
        sortAttempts(list);
        list.forEach((a,i)=>{ a.n = i+1; });
        if (list.length) out.attemptsByQid[qid] = list;
      }
    }

    // migrate answers (last summary) -> synthetic attempt if no attempts at all
    for (const [qid, a] of Object.entries(out.answers)) {
      if (!a || typeof a !== 'object') continue;
      const list = Array.isArray(out.attemptsByQid[qid]) ? out.attemptsByQid[qid] : [];
      if (list.length === 0) {
        out.attemptsByQid[qid] = [normalizeAttempt({
          qid, n:1, choice: a.choice ?? null,
          correct: (a.correct === true || a.correct === false) ? a.correct : null,
          at: a.at || null, durationMs: null, mode: null, sessionId: null,
        }, qid, 1)];
      } else {
        // ensure last summary is present (do not overwrite history; append only if newer than last and different)
        const last = list[list.length - 1];
        const aAt = Date.parse(a.at || 0) || 0;
        const lAt = Date.parse(last.at || 0) || 0;
        const same = String(last.choice ?? '') === String(a.choice ?? '') && last.correct === a.correct;
        if (a.at && aAt > lAt && !same) {
          list.push(normalizeAttempt({ qid, n:list.length+1, choice:a.choice ?? null, correct: a.correct, at:a.at, durationMs:null, mode:null, sessionId:null }, qid, list.length+1));
          sortAttempts(list); list.forEach((x,i)=>{ x.n=i+1; });
          out.attemptsByQid[qid] = list;
        }
      }
    }

    // ensure any wrong attempt marks mistake (migration rule)
    for (const [qid, arr] of Object.entries(out.attemptsByQid)) {
      const list = Array.isArray(arr) ? arr : [];
      if (list.some(x => x.correct === false)) {
        const m = out.mistakes[qid] || { qid, inMistakes:false, reasons:{wrong:false,unsure:false,manual:false}, addedAt:null, lastAt:null };
        m.reasons = m.reasons || {wrong:false,unsure:false,manual:false};
        m.reasons.wrong = true;
        m.inMistakes = true;
        if (!m.addedAt) m.addedAt = (list.find(x=>x.correct===false)?.at) || list[0]?.at || null;
        m.lastAt = list[list.length-1]?.at || m.lastAt || null;
        out.mistakes[qid] = m;
      } else if (list.length) {
        const m = out.mistakes[qid];
        if (m) m.lastAt = list[list.length-1]?.at || m.lastAt || null;
      }
    }

    // normalize mistakes objects
    for (const [qid, m] of Object.entries(out.mistakes)) {
      if (!m || typeof m !== 'object') { delete out.mistakes[qid]; continue; }
      m.qid = qid;
      m.reasons = m.reasons || {wrong:false,unsure:false,manual:false};
      m.reasons.wrong = !!m.reasons.wrong;
      m.reasons.unsure = !!m.reasons.unsure;
      m.reasons.manual = !!m.reasons.manual;
      m.inMistakes = !!m.inMistakes;
      if (!m.inMistakes && (m.reasons.wrong || m.reasons.unsure || m.reasons.manual)) m.inMistakes = true; // safety
      if (m.inMistakes && !m.addedAt) m.addedAt = m.lastAt || nowIso();
    }

    out.version = Math.max(Number(out.version || 1), 3);
    return out;
  }

  function mergeAttemptLists(aList, bList, qid) {
    const map = new Map();
    for (const src of [aList || [], bList || []]) {
      for (const raw of src) {
        const a = normalizeAttempt(raw, qid, 0);
        const key = `${a.at||''}|${a.choice||''}|${a.correct}|${a.mode||''}|${a.sessionId||''}|${a.durationMs ?? ''}|${a.n||''}`;
        if (!map.has(key)) map.set(key, a);
      }
    }
    const merged = sortAttempts(Array.from(map.values()));
    merged.forEach((a,i)=>{ a.n = i+1; a.qid = qid; });
    return merged;
  }

  function markMistake(qid, reason) {
    const m = ensureMistake(qid);
    m.inMistakes = true;
    if (!m.addedAt) m.addedAt = nowIso();
    if (reason === 'wrong') m.reasons.wrong = true;
    if (reason === 'unsure') m.reasons.unsure = true;
    if (reason === 'manual') m.reasons.manual = true;
    m.lastAt = nowIso();
    return m;
  }

  function unmarkMistakeReason(qid, reason) {
    const m = ensureMistake(qid);
    if (reason && m.reasons) m.reasons[reason] = false;
    m.inMistakes = !!(m.reasons.wrong || m.reasons.unsure || m.reasons.manual);
    m.lastAt = nowIso();
    return m;
  }

  function removeFromMistakes(qid) {
    const m = ensureMistake(qid);
    m.inMistakes = false;
    m.reasons = { wrong:false, unsure:false, manual:false };
    m.lastAt = nowIso();
    return m;
  }

  function recordAttempt(q, choice, meta={}) {
    const qid = q._id;
    const list = ensureAttempts(qid);
    const graded = !!q._hasAnswer;
    const isCorrect = graded ? (choice === q.correct_answer) : null;
    const attempt = normalizeAttempt({
      qid,
      n: list.length + 1,
      testKey: testKey(q),
      questionNumber: q.question_number ?? null,
      choice,
      correct: isCorrect,
      at: nowIso(),
      durationMs: (typeof meta.durationMs === 'number' ? meta.durationMs : null),
      mode: meta.mode || state.mode || null,
      sessionId: meta.sessionId || (state.session && state.session.id) || null,
    }, qid, list.length + 1);
    list.push(attempt);
    sortAttempts(list);
    list.forEach((a,i)=>{ a.n = i+1; });

    // keep answers map as last-attempt summary for compat
    state.answers[qid] = {
      choice,
      correct: isCorrect,
      graded,
      revealed: true,
      at: attempt.at,
      attempt: attempt.n,
    };

    if (isCorrect === false) {
      const m = markMistake(qid, 'wrong');
      m.lastAt = attempt.at;
    } else {
      const m = ensureMistake(qid);
      m.lastAt = attempt.at;
      // keep inMistakes/reasons as-is (no auto removal)
    }
    return attempt;
  }

  function reviewReasonLabels(r) {
    const m = r && r.reasons ? r : ensureMistake(r?.qid);
    if (!m) return [];
    const out = [];
    if (m.reasons?.wrong) out.push('غلط');
    if (m.reasons?.unsure) out.push('مو متأكد');
    if (m.reasons?.manual) out.push('علّمته للمراجعة');
    return out;
  }

  function isMasteredSuggestion(qid) { // disabled (no auto-remove suggestions)
    return false;
  }

  // ---------- Storage ----------
  function loadLocalProgress() {
    try {
      const raw = localStorage.getItem('qudurat_progress_v1') || localStorage.getItem('qudurat_progress_backup');
      if (!raw) return null;
      return remapProgressAliases(JSON.parse(raw));
    } catch { return null; }
  }
  function saveLocalProgress() {
    const payload = buildProgressPayload();
    try { localStorage.setItem('qudurat_progress_v1', JSON.stringify(payload)); } catch (e) { console.warn('localStorage save failed', e); }
    try { localStorage.setItem('qudurat_progress_backup', JSON.stringify(payload)); } catch {}
    state.lastSavedAt = new Date();
    const t = state.lastSavedAt.toLocaleTimeString('ar-SA');
    setSaveStatus('تم الحفظ على هذا الجهاز ' + t);
    // also try server save (best effort, only when online)
    if (navigator.onLine) {
      fetch('/api/progress', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }).then(r => {
        if (r && r.ok) setSaveStatus('تم الحفظ (جهاز + سيرفر) ' + t);
      }).catch(() => {});
    }
  }
  function buildProgressPayload() {
    // build answers summary from attempts (compat)
    const answers = { ...(state.answers || {}) };
    for (const [qid, arr] of Object.entries(state.attemptsByQid || {})) {
      if (!Array.isArray(arr) || !arr.length) continue;
      const last = arr[arr.length - 1];
      answers[qid] = {
        choice: last.choice ?? null,
        correct: (last.correct === true || last.correct === false) ? last.correct : null,
        graded: (last.correct === true || last.correct === false),
        revealed: true,
        at: last.at || null,
        attempt: last.n || arr.length,
      };
    }
    return {
      version: 3,
      id_alias_version: ID_ALIAS_VERSION,
      updated_at: nowIso(),
      last_position: state.session ? {
        mode: state.mode,
        testKey: state.selectedTestKey,
        questionId: state.questions[state.index]?._id || null,
        index: state.index,
        questionIds: state.questions.map(q => q._id),
      } : (migrateProgressData(loadLocalProgress())?.last_position || null),
      answers,
      hidden_answers: Array.from(state.hiddenAnswers || []),
      mistakes: state.mistakes || {},
      attemptsByQid: state.attemptsByQid || {},
      // keep legacy key for backward compat (not used as source of truth)
      reviews: state.reviews || {},
      tts: { voice: state.tts.edgeVoice, rate: state.tts.rate, playbackRate: state.tts.playbackRate, auto: state.tts.auto, mode: state.tts.mode }
    };
  }
  async function loadServerProgress() {
    try {
      const res = await fetch('/api/progress', { cache: 'no-store' });
      if (!res.ok) return null;
      return await res.json();
    } catch (_) { return null; }
  }

  function mergeProgress(localRaw, serverRaw) {
    const local = migrateProgressData(remapProgressAliases(localRaw));
    const server = migrateProgressData(remapProgressAliases(serverRaw));
    if (!local && !server) return null;
    if (!local) return server;
    if (!server) return local;
    const lt = Date.parse(local.updated_at || 0) || 0;
    const st = Date.parse(server.updated_at || 0) || 0;
    const base = st >= lt ? server : local;
    const other = st >= lt ? local : server;

    // answers summary (last by at)
    const answers = { ...(other.answers || {}), ...(base.answers || {}) };
    for (const k of Object.keys(other.answers || {})) {
      const a = (other.answers || {})[k];
      const b = (base.answers || {})[k];
      if (a && b) answers[k] = (Date.parse(a.at||0) >= Date.parse(b.at||0)) ? a : b;
      else answers[k] = a || b;
    }

    // merge attempts (union, never delete)
    const attemptsByQid = {};
    const qids = new Set([...Object.keys(other.attemptsByQid||{}), ...Object.keys(base.attemptsByQid||{})]);
    for (const qid of qids) {
      attemptsByQid[qid] = mergeAttemptLists((base.attemptsByQid||{})[qid], (other.attemptsByQid||{})[qid], qid);
      if (attemptsByQid[qid].length) {
        const last = attemptsByQid[qid][attemptsByQid[qid].length-1];
        answers[qid] = { choice:last.choice ?? null, correct: (last.correct===true||last.correct===false)?last.correct:null, graded:(last.correct===true||last.correct===false), revealed:true, at:last.at||null, attempt:last.n };
      }
    }

    // merge mistakes (union; never lose inMistakes; never auto-remove)
    const mistakes = { ...(other.mistakes || {}), ...(base.mistakes || {}) };
    const mids = new Set([...Object.keys(other.mistakes||{}), ...Object.keys(base.mistakes||{})]);
    for (const qid of mids) {
      const a = (other.mistakes || {})[qid] || {};
      const b = (base.mistakes || {})[qid] || {};
      const reasons = {
        wrong: !!((a.reasons||{}).wrong || (b.reasons||{}).wrong),
        unsure: !!((a.reasons||{}).unsure || (b.reasons||{}).unsure),
        manual: !!((a.reasons||{}).manual || (b.reasons||{}).manual),
      };
      const inMistakes = !!(a.inMistakes || b.inMistakes || reasons.wrong || reasons.unsure || reasons.manual);
      const lastAt = (Date.parse(a.lastAt||0) >= Date.parse(b.lastAt||0)) ? (a.lastAt || b.lastAt || null) : (b.lastAt || a.lastAt || null);
      const addedAt = (a.addedAt && b.addedAt) ? ((Date.parse(a.addedAt)<=Date.parse(b.addedAt))?a.addedAt:b.addedAt) : (a.addedAt || b.addedAt || null);
      mistakes[qid] = { qid, inMistakes, reasons, addedAt: inMistakes ? (addedAt || lastAt) : (addedAt || null), lastAt };
    }

    // if attempts show wrong but mistake missing, keep it in mistakes
    for (const [qid, arr] of Object.entries(attemptsByQid)) {
      if (arr.some(x => x.correct === false)) {
        const m = mistakes[qid] || { qid, inMistakes:true, reasons:{wrong:true,unsure:false,manual:false}, addedAt:null, lastAt:null };
        m.reasons = m.reasons || {wrong:false,unsure:false,manual:false};
        m.reasons.wrong = true; m.inMistakes = true;
        m.lastAt = arr[arr.length-1]?.at || m.lastAt || null;
        if (!m.addedAt) m.addedAt = (arr.find(x=>x.correct===false)?.at) || m.lastAt;
        mistakes[qid] = m;
      }
    }

    return {
      ...base,
      version: Math.max(Number(base.version||1), Number(other.version||1), 3),
      updated_at: (st >= lt ? (base.updated_at || other.updated_at) : (other.updated_at || base.updated_at)) || nowIso(),
      answers,
      hidden_answers: Array.from(new Set([...(other.hidden_answers || []), ...(base.hidden_answers || [])])),
      attemptsByQid,
      mistakes,
      reviews: { ...(other.reviews||{}), ...(base.reviews||{}) }, // legacy preserved
    };
  }

  function persistPosition() {
    saveLocalProgress();
  }

  function stopTimer() {
    if (state.timerId) {
      clearInterval(state.timerId);
      state.timerId = null;
    }
  }

  function startTimer() {
    stopTimer();
    els.timer.classList.remove('hidden', 'danger');
    updateTimerUI();
    state.timerId = setInterval(() => {
      if (!state.session || state.mode !== 'test') return;
      state.session.remainingSec -= 1;
      if (state.session.remainingSec <= 0) {
        state.session.remainingSec = 0;
        updateTimerUI();
        finishSession('انتهى الوقت.');
        return;
      }
      updateTimerUI();
      // save every 10 seconds
      if (state.session.remainingSec % 10 === 0) saveLocalProgress();
    }, 1000);
  }

  function updateTimerUI() {
    if (!state.session || state.mode !== 'test') {
      els.timer.classList.add('hidden');
      return;
    }
    els.timer.classList.remove('hidden');
    els.timer.textContent = fmtTime(state.session.remainingSec);
    els.timer.classList.toggle('danger', state.session.remainingSec <= 30);
  }

  function currentQuestion() {
    return state.questions[state.index] || null;
  }

  // ---------- Render question ----------
  function renderQuestion() {
    const q = currentQuestion();
    if (!q) { showEmpty(); return; }
    state._qShownAt = Date.now();

    const total = state.questions.length;
    const pos = state.index + 1;
    els.qCounter.textContent = `${pos} / ${total}`;
    els.progressBar.style.width = `${Math.round((pos / total) * 100)}%`;
    els.qTestModel.textContent = testLabel(q);
    if (els.qSection) els.qSection.textContent = sectionLabel(q);
    els.qType.textContent = q._kind || q.type || 'غير مصنف';
    if (els.qUserAnswerBadge) els.qUserAnswerBadge.classList.toggle('hidden', !q._userAnswer);
    const hasUnconfirmedSource = !!q._sourceUnconfirmedLabel;
    const hideAnswerForTest = state.mode === 'test' && !state.session?.finished;
    if (els.qUnconfirmedAnswerBadge) {
      if (hasUnconfirmedSource) {
        const sourceName = unconfirmedSourceName(q);
        els.qUnconfirmedAnswerBadge.textContent = hideAnswerForTest
          ? `جواب غير مؤكد متوفر — ${sourceName}`
          : `جواب غير مؤكد: ${q._sourceUnconfirmedLabel} — ${sourceName}`;
        els.qUnconfirmedAnswerBadge.classList.remove('hidden');
      } else {
        els.qUnconfirmedAnswerBadge.textContent = '';
        els.qUnconfirmedAnswerBadge.classList.add('hidden');
      }
    }
    if (els.qNoAnswerBadge) {
      els.qNoAnswerBadge.textContent = q._answerStatus === 5 ? 'لا يوجد جواب في المصدر' : 'بدون إجابة مؤكدة';
      els.qNoAnswerBadge.classList.toggle('hidden', !!q._hasAnswer || hasUnconfirmedSource || !!q._userAnswer);
    }
    const qText = (q.question && String(q.question).trim()) ? q.question : 'نص السؤال غير موجود في المصدر';
    els.questionText.textContent = qText;

    // Passage is shown only when the map explicitly allows it for this question kind.
    const showPassage = !!(q._showPassage && q.passage);
    if (showPassage) {
      els.passageBox.classList.remove('hidden');
      els.passageBox.innerHTML = '<span class="passage-label">القطعة:</span>' + esc(q.passage);
    } else {
      els.passageBox.classList.add('hidden');
      els.passageBox.innerHTML = '';
    }
    if (els.speakPassageBtn) {
      els.speakPassageBtn.classList.toggle('hidden', !showPassage);
    }
    if (els.setCorrectBtn) {
      els.setCorrectBtn.classList.toggle('hidden', !!q._hasAnswer || !!q._userAnswer || !q.options.length);
    }
    if (els.userAnswerPicker) {
      els.userAnswerPicker.classList.add('hidden');
      els.userAnswerPicker.innerHTML = '';
    }

    renderOptions(q);
    renderFeedback(q);
    renderReviewControls(q);
    updateNavButtons();
    updateTimerUI();
  }

  function renderReviewControls(q) {
    const m = state.mistakes[q._id];
    const inMistakes = !!(m && m.inMistakes);
    const labels = reviewReasonLabels(m || { reasons:{} });
    const stats = getAttemptStats(q._id);
    if (els.reviewBadge) {
      if (inMistakes) {
        const parts = [];
        parts.push('في منطقة الأخطاء' + (labels.length ? ': ' + labels.join('، ') : ''));
        if (stats.total) parts.push(`محاولات ${stats.total}`);
        if (stats.wrong) parts.push(`غلط ${stats.wrong}`);
        if (stats.correct) parts.push(`صح ${stats.correct}`);
        els.reviewBadge.textContent = parts.join(' · ');
        els.reviewBadge.classList.remove('hidden');
        els.reviewBadge.classList.remove('mastered');
      } else {
        els.reviewBadge.textContent = '';
        els.reviewBadge.classList.add('hidden');
        els.reviewBadge.classList.remove('mastered');
      }
    }
    if (els.removeReviewBtn) {
      els.removeReviewBtn.classList.toggle('hidden', !inMistakes);
      els.removeReviewBtn.textContent = 'شيله من الأخطاء';
    }
    if (els.unsureBtn) {
      els.unsureBtn.classList.toggle('active', !!(m && m.reasons && m.reasons.unsure));
    }
    if (els.markReviewBtn) {
      els.markReviewBtn.classList.toggle('active', !!(m && m.reasons && m.reasons.manual));
    }
  }

  function renderOptions(q) {
    const a = isBlankReopen(q) ? null : activeAnswer(q._id);
    const chosen = a ? a.choice : null;
    const showResult = shouldShowResult(q);

    els.optionsList.innerHTML = '';
    if (!q.options.length) {
      const div = document.createElement('div');
      div.className = 'muted';
      div.textContent = 'لا توجد خيارات مستخرجة لهذا السؤال.';
      els.optionsList.appendChild(div);
      return;
    }

    displayOptions(q).forEach((opt, i) => {
      const btn = document.createElement('button');
      btn.className = 'option-btn';
      btn.dataset.label = opt.label;

      const isChosen = chosen === opt.label;
      const isCorrect = q._hasAnswer && opt.label === q.correct_answer;
      const isWrongChosen = showResult && isChosen && q._hasAnswer && chosen !== q.correct_answer;
      const isUnconfirmedSource = showResult && !!q._sourceUnconfirmedLabel && opt.label === q._sourceUnconfirmedLabel;

      if (isChosen) btn.classList.add('selected');
      if (showResult && isCorrect) btn.classList.add('correct');
      if (isWrongChosen) btn.classList.add('wrong');
      if (isUnconfirmedSource) btn.classList.add('unconfirmed-source');
      if (showResult && q._hasAnswer && !isCorrect && !isWrongChosen && !isUnconfirmedSource) btn.classList.add('dim');
      // allow multiple attempts in learn/flash; lock only finished test
      if (state.mode === 'test' && state.session?.finished) btn.disabled = true;

      btn.innerHTML = `
        <span class="option-key">${esc(opt.label || (i+1))}</span>
        <span class="option-text">${esc(opt.text)}</span>
        ${isUnconfirmedSource ? `<span class="option-tag unconfirmed-tag">جواب غير مؤكد — ${esc(unconfirmedSourceName(q))}</span>` : ''}
      `;
      btn.addEventListener('click', () => onChoose(opt.label));
      els.optionsList.appendChild(btn);
    });
  }

  function isBlankReopen(q) {
    return !!(q && state.blankReopenQids.has(q._id));
  }
  function shouldShowResult(q) {
    if (isBlankReopen(q)) return false;
    const a = activeAnswer(q._id);
    if (!a || a.choice == null) return false;
    if (state.mode === 'learn') return true;
    if (state.mode === 'flash') return !!a.revealed;
    if (state.mode === 'test') return !!state.session?.finished;
    return false;
  }

  function noAnswerNote(q) {
    return q && q._answerNote ? ` <span class="muted">(${esc(q._answerNote)})</span>` : '';
  }
  function unconfirmedBlock(q) {
    if (!q || !q._sourceUnconfirmedLabel) return '';
    return `<div class="unconfirmed-detail">${unconfirmedDetailsHtml(q, 'جواب غير مؤكد من المصدر (غير معتمد للتصحيح)')}</div>`;
  }

  function renderFeedback(q) {
    const a = isBlankReopen(q) ? null : activeAnswer(q._id);
    els.feedbackBox.className = 'feedback hidden';
    els.feedbackBox.innerHTML = '';

    // Reopened from mistakes/review: blank slate, old attempts stay in the log.
    if (isBlankReopen(q)) {
      if (els.revealBtn) els.revealBtn.classList.add('hidden');
      showFeedback('neutral', '<strong>سؤال مفتوح من المراجعة:</strong> ابدأ من جديد بلا إجابة سابقة أو تصحيح. المحاولات القديمة محفوظة في السجل.');
      return;
    }

    // Flash mode: show reveal button logic
    els.revealBtn.classList.toggle('hidden', state.mode !== 'flash');
    if (state.mode === 'flash') {
      const revealed = a && a.revealed;
      els.revealBtn.textContent = revealed ? 'إخفاء الجواب' : 'أظهر الجواب';
      if (!revealed) return;
      if (!q._hasAnswer) {
        if (q._sourceUnconfirmedLabel) {
          showFeedback('unconfirmed', `${unconfirmedDetailsHtml(q, 'جواب غير مؤكد')}. <span class="unconfirmed-warning">هذا الجواب غير مؤكد ولا يُعتمد للتصحيح.</span>`);
        } else {
          showFeedback('neutral', `<strong>لا توجد إجابة مؤكدة</strong> لهذا السؤال في المصدر.${noAnswerNote(q)} راجعه يدويًا عند توفر الإجابة.`);
        }
      } else {
        showFeedback('neutral', `<strong>الإجابة الصحيحة:</strong> ${esc(q.correct_answer)}${q.correct_evidence ? ` <span class="muted">(${esc(q.correct_evidence)})</span>` : ''}`);
      }
      return;
    }

    if (!a || a.choice == null) {
      if (!q._hasAnswer) {
        if (q._sourceUnconfirmedLabel) {
          showFeedback('unconfirmed', `<strong>تنبيه:</strong> هذا السؤال بدون إجابة مؤكدة ولن يتم تصحيحه.${unconfirmedBlock(q)}`);
        } else {
          showFeedback('neutral', `<strong>تنبيه:</strong> هذا السؤال بدون إجابة صحيحة مؤكدة.${noAnswerNote(q)} يمكنك مذاكرته، لكن لن يتم تصحيحه.`);
        }
      }
      return;
    }

    if (state.mode === 'test' && !state.session?.finished) {
      showFeedback('neutral', `تم حفظ اختيارك: <strong>${esc(a.choice)}</strong>. النتيجة ستظهر عند إنهاء الاختبار.`);
      return;
    }

    // learn mode or finished test
    if (!q._hasAnswer) {
      if (q._sourceUnconfirmedLabel) {
        showFeedback('unconfirmed', `<strong>تم حفظ اختيارك (${esc(a.choice)}).</strong> لا توجد إجابة مؤكدة، لذلك لا يوجد تصحيح.${unconfirmedBlock(q)}`);
      } else {
        showFeedback('neutral', `<strong>تم حفظ اختيارك (${esc(a.choice)}).</strong> هذا السؤال بدون إجابة مؤكدة في المصدر، لذلك لا يوجد تصحيح.${noAnswerNote(q)}`);
      }
      return;
    }

    if (a.choice === q.correct_answer) {
      showFeedback('good', `<strong>صحيح.</strong> إجابتك: ${esc(a.choice)}.`);
    } else {
      showFeedback('bad', `<strong>غير صحيح.</strong> إجابتك: ${esc(a.choice)} — الإجابة الصحيحة: <strong>${esc(q.correct_answer)}</strong>.`);
    }
  }

  function showFeedback(kind, html) {
    els.feedbackBox.className = `feedback ${kind}`;
    els.feedbackBox.innerHTML = html;
  }

  function updateNavButtons() {
    els.prevBtn.disabled = state.index <= 0;
    const last = state.index >= state.questions.length - 1;
    els.nextBtn.textContent = last ? (state.mode === 'test' && !state.session?.finished ? 'إنهاء وعرض النتيجة' : 'إنهاء') : 'التالي';
  }

  // ---------- TTS (site-hosted offline Arabic voice + optional browser fallback) ----------
  async function loadSpeechText() {
    if (state.speechText) return state.speechText;
    if (state.speechTextPromise) return state.speechTextPromise;
    state.speechTextPromise = (async () => {
      const sources = ['./speech_text.json', './data/speech_text.json'];
      for (const src of sources) {
        try {
          const res = await fetch(src, { cache: 'default' });
          if (!res.ok) continue;
          const data = await res.json();
          if (data && data.texts && typeof data.texts === 'object') {
            state.speechText = data.texts;
            return state.speechText;
          }
        } catch (e) { /* try next copy */ }
      }
      state.speechText = {};
      return state.speechText;
    })();
    return state.speechTextPromise;
  }

  function normalizeTtsVoiceKey(raw) {
    const v = String(raw || '').trim();
    if (v === 'browser' || v.startsWith('browser:')) return v;
    if (v === 'site-clartts' || v === 'clartts' || v === 'site:clartts') return 'site-clartts';
    return 'site';
  }

  function isBrowserVoiceKey(key) {
    const v = String(key || '');
    return v === 'browser' || v.startsWith('browser:');
  }

  function normalizeTtsReadMode(mode) {
    return ['full', 'smart', 'question', 'passage', 'options'].includes(mode) ? mode : 'full';
  }

  function normalizeTtsTextStyle(style) {
    return style === 'plain' ? 'plain' : 'clear';
  }

  function normalizeTtsRepeat(n) {
    const v = Number(n);
    return (v === 2 || v === 3) ? v : 1;
  }

  function siteVoiceId(key) {
    return key === 'site-clartts' ? 'clartts' : 'kareem';
  }

  function siteVoiceModelFile(key) {
    return key === 'site-clartts' ? 'ar_JO-clartts-medium.onnx' : 'ar_JO-kareem-medium.onnx';
  }

  function vocalizedText(original) {
    const raw = original == null ? '' : String(original);
    const s = raw.trim();
    if (!s) return '';
    if (state.tts.textStyle === 'plain') return s;
    const map = state.speechText;
    return (map && (map[s] || map[raw])) || s;
  }

  function cleanSpeechPart(text) {
    let s = String(text || '');
    s = s.replace(/\u00a0/g, ' ')
         .replace(/[\u200c\u200d\u0640]/g, '')
         .replace(/[«»“”\"﴿﴾]/g, '')
         .replace(/ﷺ/g, ' صَلَّى اللهُ عَلَيْهِ وَسَلَّمَ ')
         .replace(/Windows/g, 'ويندوز')
         .replace(/Phoenix/g, 'فينكس')
         .replace(/Jones/g, 'جونز')
         .replace(/B-complex/g, 'بي كومبلكس')
         .replace(/B21/g, 'بي 21')
         .replace(/[：:؛;*]/g, '،')
         .replace(/[–—]/g, ' ')
         .replace(/…|\.{2,}/g, '،')
         .replace(/\s*\/\s*/g, '، ')
         .replace(/[_]+/g, ' ')
         .replace(/[\[\]{}()]/g, ' ')
         .replace(/[•·]/g, ' ')
         .replace(/([0-9٠-٩]+(?:[.,٫][0-9٠-٩]+)?)\s*[%٪]/g, ' $1 بالمِئَه ')
         .replace(/[%٪]/g, ' بالمِئَه ')
         .replace(/°/g, ' درجة ')
         .replace(/&/g, ' و ')
         .replace(/\s*،\s*/g, '، ')
         .replace(/،(?:\s*،)+/g, '،')
         .replace(/\s+/g, ' ')
         .replace(/^[\s،]+|[\s،]+$/g, '')
         .replace(/،\s*([.!?؟])/g, ' $1')
         .trim();
    return s;
  }

  function ensureQuestionTerminal(s) {
    if (!s) return '';
    return /[.!?؟…]$/.test(s) ? s : s + '؟';
  }

  function optionConnector(nextOption) {
    return /^ال/.test(String(nextOption || '')) ? ' أَمِ ' : ' أَمْ ';
  }

  function optionsSpeechLine(q) {
    const opts = (q ? displayOptions(q) : [])
      .map(o => cleanSpeechPart(vocalizedText(o && o.text != null ? o.text : '')))
      .filter(Boolean);
    if (!opts.length) return '';
    let line = opts[0];
    for (let i = 1; i < opts.length; i++) line += optionConnector(opts[i]) + opts[i];
    if (!/[.!?؟]$/.test(line)) line += '؟';
    return line;
  }

  function questionToSpeechText(q, includePassage=false) {
    if (!q) return '';
    const parts = [];
    if (includePassage && q.passage) {
      const p = cleanSpeechPart(vocalizedText(q.passage));
      if (p) parts.push(p);
    }
    const qtext = cleanSpeechPart(vocalizedText(q.question || ''));
    if (qtext) parts.push(ensureQuestionTerminal(qtext));
    const opts = displayOptions(q)
      .map(o => cleanSpeechPart(vocalizedText(o && o.text != null ? o.text : '')))
      .filter(Boolean);
    if (opts.length) {
      let line = opts[0];
      for (let i = 1; i < opts.length; i++) line += optionConnector(opts[i]) + opts[i];
      if (!/[.!?؟]$/.test(line)) line += '؟';
      parts.push(line);
    }
    return parts.filter(Boolean).join(' ');
  }

  // Reading modes/cases:
  // full     : question then options
  // smart    : passage first when the question has one, then question + options
  // question : question only
  // passage  : passage (if any) + question + options
  // options  : options only
  function questionSpeechParts(q, method = 'full') {
    if (!q) return [];
    const mode = normalizeTtsReadMode(method);
    const passage = q.passage ? cleanSpeechPart(vocalizedText(q.passage)) : '';
    const qtextRaw = cleanSpeechPart(vocalizedText(q.question || ''));
    const qtext = qtextRaw ? ensureQuestionTerminal(qtextRaw) : '';
    const optionsLine = optionsSpeechLine(q);
    if (mode === 'question') return qtext ? [qtext] : [];
    if (mode === 'options') return optionsLine ? [optionsLine] : [];
    const parts = [];
    if ((mode === 'smart' || mode === 'passage') && passage) parts.push(passage);
    if (qtext) parts.push(qtext);
    if (optionsLine) parts.push(optionsLine);
    return parts.filter(Boolean);
  }

  function passageToSpeechText(q) {
    if (!q || !q.passage) return '';
    return cleanSpeechPart(vocalizedText(q.passage));
  }

  function normalizeTtsMode(mode) {
    return mode === 'browser' ? 'browser' : 'site';
  }

  function populateBrowserVoiceOptions() {
    const sel = els.ttsVoiceSelect;
    if (!sel) return;
    [...sel.querySelectorAll('option[data-browser-voice="1"]')].forEach(o => o.remove());
    for (const v of state.tts.arabicVoices) {
      const uri = encodeURIComponent(v.voiceURI || v.name || '');
      if (!uri) continue;
      const opt = document.createElement('option');
      opt.value = 'browser:' + uri;
      opt.dataset.browserVoice = '1';
      opt.textContent = `صوت المتصفح — ${v.name} (${v.lang})`;
      sel.appendChild(opt);
    }
    sel.value = state.tts.voiceKey;
    if (sel.value !== state.tts.voiceKey) sel.value = 'browser';
  }

  function selectBrowserVoice() {
    const key = state.tts.voiceKey;
    if (key.startsWith('browser:')) {
      const uri = decodeURIComponent(key.slice(8));
      const found = state.tts.voices.find(v => (v.voiceURI || '') === uri || v.name === uri);
      if (found) { state.tts.selected = found; return; }
    }
    state.tts.selected = state.tts.arabicVoices[0] || state.tts.voices[0] || null;
  }

  function initTTS() {
    state.tts.supported = ('speechSynthesis' in window) && ('SpeechSynthesisUtterance' in window);
    const savedAuto = localStorage.getItem('qudurat_auto_speak');
    const savedVoice = localStorage.getItem('qudurat_tts_voice');
    const savedRate = localStorage.getItem('qudurat_tts_playback_rate');
    const savedMode = localStorage.getItem('qudurat_tts_mode');
    const savedReadMode = localStorage.getItem('qudurat_tts_read_mode');
    const savedTextStyle = localStorage.getItem('qudurat_tts_text_style');
    const savedRepeat = localStorage.getItem('qudurat_tts_repeat');
    state.tts.auto = savedAuto === '1';
    if (savedRate) {
      const n = Number(savedRate);
      if (Number.isFinite(n) && n >= 0.8 && n <= 2.5) state.tts.playbackRate = n;
    }
    state.tts.readMode = normalizeTtsReadMode(savedReadMode);
    state.tts.textStyle = normalizeTtsTextStyle(savedTextStyle);
    state.tts.repeat = normalizeTtsRepeat(savedRepeat);
    // Old edge/server/browser values migrate to the site voice by default.
    // Browser speech stays available only when explicitly selected.
    let voiceKey = savedVoice ? normalizeTtsVoiceKey(savedVoice) : null;
    if (!voiceKey) voiceKey = savedMode === 'browser' ? 'browser' : 'site';
    state.tts.voiceKey = voiceKey;
    state.tts.mode = isBrowserVoiceKey(voiceKey) ? 'browser' : 'site';
    state.tts.edgeVoice = voiceKey;
    state.tts.edgeAvailable = true;
    state.tts.rate = '+0%';

    if (!state.tts.audio) state.tts.audio = new Audio();
    state.tts.audio.preload = 'auto';
    state.tts.audio.playbackRate = state.tts.playbackRate;
    state.tts.audio.onended = () => {
      const pb = state.tts.playback;
      const a = state.tts.audio;
      if (!pb || pb.seq !== state.tts.reqSeq || !pb.currentUrl) return;
      if (a && a.src !== pb.currentUrl) return;
      if (pb.currentUrl) {
        try { URL.revokeObjectURL(pb.currentUrl); } catch {}
        pb.urls.delete(pb.currentUrl);
        pb.currentUrl = null;
      }
      pb.playing = false;
      state.tts.isPlaying = !!(pb.queue.length || !pb.done);
      pumpQueue(pb);
    };
    state.tts.audio.onerror = () => {
      const pb = state.tts.playback;
      const a = state.tts.audio;
      if (!pb || pb.seq !== state.tts.reqSeq || !pb.currentUrl) return;
      if (a && a.src !== pb.currentUrl) return;
      if (pb.currentUrl) {
        try { URL.revokeObjectURL(pb.currentUrl); } catch {}
        pb.urls.delete(pb.currentUrl);
        pb.currentUrl = null;
      }
      pb.playing = false;
      pumpQueue(pb);
    };

    if (els.autoSpeakToggle) els.autoSpeakToggle.checked = state.tts.auto;
    if (els.ttsVoiceSelect) els.ttsVoiceSelect.value = state.tts.voiceKey;
    if (els.ttsReadModeSelect) els.ttsReadModeSelect.value = state.tts.readMode;
    if (els.ttsTextStyleSelect) els.ttsTextStyleSelect.value = state.tts.textStyle;
    if (els.ttsRepeatSelect) els.ttsRepeatSelect.value = String(state.tts.repeat);
    if (els.ttsRateRange) els.ttsRateRange.value = String(state.tts.playbackRate);
    if (els.ttsRateLabel) els.ttsRateLabel.textContent = state.tts.playbackRate.toFixed(2).replace(/\.00$/,'.0').replace(/0$/,'') + 'x';

    // browser voices (optional fallback + individual browser voices)
    if (state.tts.supported) {
      const loadVoices = () => {
        const voices = window.speechSynthesis.getVoices() || [];
        state.tts.voices = voices;
        state.tts.arabicVoices = voices.filter(v => /^ar(\b|-|_)/i.test(v.lang || '') || /arabic|عرب/i.test(v.name || ''));
        populateBrowserVoiceOptions();
        selectBrowserVoice();
      };
      loadVoices();
      window.speechSynthesis.onvoiceschanged = loadVoices;
    }

    setTtsStatus(state.tts.mode === 'browser' ? 'وضع صوت المتصفح.' : 'صوت الموقع جاهز عند أول قراءة.');
    // Start loading the speech overlay in the background so first read is fast.
    loadSpeechText().catch(() => {});
    warmSiteTtsSoon(650);

    // stop on tab close/hide
    window.addEventListener('beforeunload', () => { stopSpeak(); });
    window.addEventListener('pagehide', () => { stopSpeak(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) stopSpeak(); });
  }

  function setTtsStatus(msg) { if (els.ttsVoiceStatus) els.ttsVoiceStatus.textContent = msg; }

  function getSiteTtsModule() {
    if (!state.tts.engineModule) {
      state.tts.engineModule = import('./tts/engine.js').catch((e) => {
        state.tts.engineModule = null;
        throw e;
      });
    }
    return state.tts.engineModule;
  }

  function warmSiteTtsSoon(delay = 650) {
    if (state.tts.mode === 'browser') return;
    const voice = siteVoiceId(state.tts.voiceKey);
    if (state.tts.engineReady && state.tts.engineReadyKey === voice) return;
    if (state.tts.warmTimer) return;
    state.tts.warmTimer = setTimeout(() => {
      state.tts.warmTimer = null;
      if (state.tts.mode !== 'browser') preloadSiteTts();
    }, delay);
  }

  async function preloadSiteTts() {
    if (state.tts.mode === 'browser') return;
    const key = state.tts.voiceKey;
    const voiceParam = siteVoiceId(key);
    if (state.tts.engineReady && state.tts.engineReadyKey === voiceParam) return;
    if (state.tts.preloading && state.tts.preloadingKey === voiceParam) return;
    state.tts.preloading = true;
    state.tts.preloadingKey = voiceParam;
    try {
      const mod = await getSiteTtsModule();
      if (!mod.isSupported()) throw new Error('WebAssembly غير مدعوم');
      if (state.tts.mode !== 'browser' && !state.tts.isPlaying && key === state.tts.voiceKey) setTtsStatus('جارٍ تجهيز صوت الموقع...');
      await mod.preload(voiceParam);
      if (key === state.tts.voiceKey) {
        state.tts.engineReady = true;
        state.tts.engineReadyKey = voiceParam;
        state.tts.engineFailed = false;
        if (state.tts.mode !== 'browser' && !state.tts.isPlaying) setTtsStatus('جاهز (صوت الموقع).');
      }
    } catch (e) {
      console.warn('site TTS preload failed', e);
      state.tts.engineFailed = true;
      if (state.tts.mode !== 'browser' && !state.tts.isPlaying) setTtsStatus('صوت الموقع غير جاهز — سيُستخدم صوت المتصفح كاحتياطي.');
    } finally {
      if (state.tts.preloadingKey === voiceParam) {
        state.tts.preloading = false;
        state.tts.preloadingKey = null;
      }
    }
  }

  function preloadSiteTtsWhenCached() {
    const voice = siteVoiceId(state.tts.voiceKey);
    if (state.tts.mode === 'browser' || (state.tts.engineReady && state.tts.engineReadyKey === voice) || state.tts.preloading) return;
    const modelPath = './tts/models/' + siteVoiceModelFile(state.tts.voiceKey);
    const hasModel = async () => {
      if (!('caches' in window)) return false;
      try { return !!(await caches.match(modelPath)); } catch { return false; }
    };
    (async () => {
      if (await hasModel()) { preloadSiteTts(); return; }
      if ('serviceWorker' in navigator) {
        const retry = async () => {
          if (state.tts.mode === 'browser') return;
          const modelPathNow = './tts/models/' + siteVoiceModelFile(state.tts.voiceKey);
          try {
            if (await caches.match(modelPathNow)) preloadSiteTts();
          } catch {}
        };
        navigator.serviceWorker.ready.then(retry).catch(() => {});
        navigator.serviceWorker.addEventListener('controllerchange', () => setTimeout(retry, 300));
      }
    })();
  }

  function abortTtsFetches(opts = {}) {
    if (state.tts.fetchController) {
      try { state.tts.fetchController.abort(); } catch {}
      state.tts.fetchController = null;
    }
    if (opts.abortPrefetch !== false) {
      for (const [, ctrl] of state.tts.prefetchControllers) {
        try { ctrl.abort(); } catch {}
      }
      state.tts.prefetchControllers.clear();
    }
  }

  function stopSpeak(opts = {}) {
    // invalidate any in-flight playback request
    state.tts.reqSeq++;
    state.tts.isPlaying = false;
    if (state.tts.autoSpeakTimer) { clearTimeout(state.tts.autoSpeakTimer); state.tts.autoSpeakTimer = null; }
    const pb = state.tts.playback;
    if (pb) {
      pb.seq = -1;
      pb.done = true;
      pb.queue = [];
      if (pb.timer) { clearTimeout(pb.timer); pb.timer = null; }
      for (const url of pb.urls) {
        try { URL.revokeObjectURL(url); } catch {}
      }
      pb.urls.clear();
      pb.currentUrl = null;
      state.tts.playback = null;
    }
    abortTtsFetches({ abortPrefetch: opts.abortPrefetch !== false });
    // stop single audio object
    const a = state.tts.audio;
    if (a) {
      try { a.pause(); } catch {}
      try { a.currentTime = 0; } catch {}
      // detach src to fully stop network/decoding on some browsers
      try { a.removeAttribute('src'); a.load(); } catch {}
    }
    if (state.tts.objectUrl) {
      try { URL.revokeObjectURL(state.tts.objectUrl); } catch {}
      state.tts.objectUrl = null;
    }
    if (state.tts.supported) try { window.speechSynthesis.cancel(); } catch {}
    if (!opts.silent) setTtsStatus('متوقف.');
  }

  function speakTextBrowser(text, seq) {
    if (!state.tts.supported) { setTtsStatus('لا يوجد صوت متصفح متاح.'); return; }
    const t = String(text || '').trim();
    if (!t) return;
    const u = new SpeechSynthesisUtterance(t);
    selectBrowserVoice();
    if (state.tts.selected) u.voice = state.tts.selected;
    u.lang = (state.tts.selected && /^ar/i.test(state.tts.selected.lang)) ? state.tts.selected.lang : (state.tts.arabicVoices[0]?.lang || 'ar-SA');
    u.rate = Math.min(2.5, Math.max(0.8, state.tts.playbackRate));
    u.pitch = 1;
    u.onend = () => { if (seq === state.tts.reqSeq) { state.tts.isPlaying = false; setTtsStatus('انتهت القراءة.'); } };
    u.onerror = () => { if (seq === state.tts.reqSeq) { state.tts.isPlaying = false; } };
    state.tts.isPlaying = true;
    window.speechSynthesis.speak(u);
  }

  async function playQueueBlob(blob, pb) {
    if (!pb || pb.seq !== state.tts.reqSeq) return;
    const a = state.tts.audio || new Audio();
    state.tts.audio = a;
    a.preload = 'auto';
    if (pb.currentUrl) {
      try { URL.revokeObjectURL(pb.currentUrl); pb.urls.delete(pb.currentUrl); } catch {}
      pb.currentUrl = null;
    }
    const url = URL.createObjectURL(blob);
    pb.currentUrl = url;
    pb.urls.add(url);
    try { a.pause(); } catch {}
    a.src = url;
    a.playbackRate = Math.min(2.5, Math.max(0.8, state.tts.playbackRate));
    pb.playing = true;
    pb.lastPlayed = true;
    state.tts.isPlaying = true;
    if (!pb.statusStarted) {
      pb.statusStarted = true;
      setTtsStatus('تشغيل (صوت الموقع).');
    }
    try {
      await a.play();
    } catch (e) {
      if (pb.seq === state.tts.reqSeq) {
        pb.playing = false;
        state.tts.isPlaying = false;
        setTtsStatus('تعذر تشغيل الصوت — اضغط زر القراءة مرة ثانية.');
      }
    }
  }

  function pumpQueue(pb) {
    if (!pb || pb.seq !== state.tts.reqSeq) return;
    if (pb.playing || pb.timer) return;
    if (pb.queue.length) {
      const item = pb.queue.shift();
      const start = () => {
        pb.timer = null;
        if (pb.seq !== state.tts.reqSeq) return;
        if (!state.tts.playback || state.tts.playback.seq !== pb.seq) return;
        pb.playing = true;
        playQueueBlob(item.blob, pb).catch(() => {});
      };
      const gap = pb.lastPlayed ? (item.gapBefore || 0) : 0;
      if (gap > 0) { pb.timer = setTimeout(start, gap); return; }
      start();
    } else if (pb.done) {
      state.tts.isPlaying = false;
      setTtsStatus('انتهت القراءة.');
    }
  }

  function expandRepeatParts(parts) {
    const r = normalizeTtsRepeat(state.tts.repeat);
    if (r <= 1) return parts.slice();
    const out = [];
    for (let i = 0; i < r; i++) out.push(...parts);
    return out;
  }

  async function speakParts(parts, opts = {}) {
    const base = (parts || []).map(x => String(x || '').trim()).filter(Boolean);
    if (!base.length) return;
    const allParts = expandRepeatParts(base);
    const qid = opts.qid || (currentQuestion()?._id || null);
    const text = allParts.join(' ');
    stopSpeak({ silent: true });
    const seq = ++state.tts.reqSeq;
    state.tts.lastText = text;
    state.tts.lastQid = qid;
    state.tts.isPlaying = false;

    if (state.tts.mode === 'browser') {
      setTtsStatus('قراءة بصوت المتصفح.');
      speakTextBrowser(text, seq);
      return;
    }

    setTtsStatus('جارٍ تجهيز الصوت...');
    let pb = null;
    try {
      const mod = await getSiteTtsModule();
      if (seq !== state.tts.reqSeq) return;
      pb = { seq, queue: [], started: false, done: false, playing: false, timer: null,
             urls: new Set(), currentUrl: null, lastPlayed: false, statusStarted: false };
      state.tts.playback = pb;
      const voice = siteVoiceId(state.tts.voiceKey);
      for (let si = 0; si < allParts.length; si++) {
        if (seq !== state.tts.reqSeq) return;
        await mod.synthesizeStream(allParts[si], {
          voice,
          maxLen: 220,
          isCancelled: () => seq !== state.tts.reqSeq,
          onProgress: (done, total) => {
            if (seq !== state.tts.reqSeq || pb.statusStarted) return;
            if (total > 1 && done < total) setTtsStatus(`جارٍ تجهيز الصوت... (${done + 1}/${total})`);
            else setTtsStatus('جارٍ تجهيز الصوت...');
          },
          onChunk: (blob, idx) => {
            if (seq !== state.tts.reqSeq) return;
            const gapBefore = idx === 0 ? (si === 0 ? 0 : 300) : 110;
            pb.queue.push({ blob, gapBefore });
            if (!pb.started) { pb.started = true; state.tts.isPlaying = true; }
            pumpQueue(pb);
          }
        });
      }
      if (seq !== state.tts.reqSeq) return;
      state.tts.engineReady = true;
      state.tts.engineReadyKey = voice;
      if (!pb.started) throw new Error('لم يتم توليد صوت');
      pb.done = true;
      pumpQueue(pb);
    } catch (e) {
      if (seq !== state.tts.reqSeq) return;
      console.warn('site TTS failed, fallback to browser', e);
      if (pb && pb.started) {
        pb.done = true;
        if (!pb.playing && !pb.queue.length) { state.tts.isPlaying = false; setTtsStatus('انتهت القراءة.'); }
        else pumpQueue(pb);
        return;
      }
      if (pb && pb.timer) { clearTimeout(pb.timer); pb.timer = null; }
      state.tts.playback = null;
      setTtsStatus('تعذر صوت الموقع، تم التحويل لصوت المتصفح.');
      speakTextBrowser(text, seq);
    }
  }

  async function speakText(text, opts = {}) {
    const t = String(text || '').trim();
    if (!t) return;
    await speakParts([t], opts);
  }

  async function speakCurrentQuestion(includePassage=false) {
    const q = currentQuestion();
    if (!q) return;
    try { await loadSpeechText(); } catch (e) {}
    const q2 = currentQuestion();
    if (!q2 || q2._id !== q._id) return;
    const method = includePassage ? 'passage' : state.tts.readMode;
    let parts = questionSpeechParts(q2, method);
    if (!parts.length) {
      const fallback = questionToSpeechText(q2, includePassage);
      if (fallback) parts = [fallback];
    }
    if (!parts.length) return;
    speakParts(parts, { qid: q2._id });
  }

  async function speakPassageCurrent() {
    const q = currentQuestion();
    if (!q || !q.passage) return;
    try { await loadSpeechText(); } catch (e) {}
    const q2 = currentQuestion();
    if (!q2 || q2._id !== q._id) return;
    const text = passageToSpeechText(q2);
    if (!text) return;
    speakParts([text], { qid: q2._id });
  }

  function maybeAutoSpeak() {
    if (!state.tts.auto) { prefetchUpcoming(); return; }
    if (state.tts.autoSpeakTimer) { clearTimeout(state.tts.autoSpeakTimer); state.tts.autoSpeakTimer = null; }
    // small delay so render settles
    state.tts.autoSpeakTimer = setTimeout(() => {
      state.tts.autoSpeakTimer = null;
      speakCurrentQuestion(false);
    }, 120);
  }

  function prefetchUpcoming() {
    // disabled: avoid background audio work unless explicitly requested
    return;
  }

  function toggleSpeakCurrent() {
    // stop/start
    if (state.tts.isPlaying || (state.tts.supported && window.speechSynthesis && window.speechSynthesis.speaking)) {
      stopSpeak();
    } else {
      speakCurrentQuestion(false);
    }
  }

  // ---------- Session ----------
  function startSession(mode, questions, startIndex = 0) {
    stopSpeak();
    stopTimer();
    hideReviewPage();
    hideNoAnswerPage();
    state.mode = mode;
    state.questions = questions.slice();
    state.index = Math.min(Math.max(0, startIndex), Math.max(0, state.questions.length - 1));
    state.session = {
      id: newSessionId(),
      mode,
      questionIds: state.questions.map(q => q._id),
      index: state.index,
      startedAt: nowIso(),
      finished: false,
      durationSec: mode === 'test' ? Math.max(60, state.questions.length * 45) : null,
      remainingSec: mode === 'test' ? Math.max(60, state.questions.length * 45) : null,
    };
    document.querySelectorAll('.mode-btn').forEach(b => b.classList.toggle('active', b.dataset.mode === mode));
    els.emptyState.classList.add('hidden');
    els.resultView.classList.add('hidden');
    els.questionView.classList.remove('hidden');
    if (mode === 'test') startTimer();
    renderQuestion();
    persistPosition();
    maybeAutoSpeak();
    if (!state.tts.auto) prefetchUpcoming();
  }


  function downloadProgressBackup() {
    const payload = buildProgressPayload();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
    const a = document.createElement('a');
    const ts = new Date().toISOString().replace(/[:.]/g,'-');
    a.href = URL.createObjectURL(blob);
    a.download = `qudurat-progress-${ts}.json`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 0);
  }

  function applyProgressToState(merged) {
    if (!merged) return;
    state.answers = merged.answers || {};
    state.hiddenAnswers = new Set(Array.isArray(merged.hidden_answers) ? merged.hidden_answers : []);
    state.reviews = merged.reviews || {};
    state.mistakes = merged.mistakes || {};
    state.attemptsByQid = merged.attemptsByQid || {};
    if (merged.tts) {
      if (merged.tts.rate) state.tts.rate = merged.tts.rate;
      if (typeof merged.tts.playbackRate === 'number') state.tts.playbackRate = merged.tts.playbackRate;
      if (typeof merged.tts.auto === 'boolean') state.tts.auto = merged.tts.auto;
      const savedKey = localStorage.getItem('qudurat_tts_voice');
      const mergedKey = normalizeTtsVoiceKey(merged.tts.voice || merged.tts.mode || 'site');
      const key = savedKey ? normalizeTtsVoiceKey(savedKey) : mergedKey;
      state.tts.voiceKey = key;
      state.tts.mode = isBrowserVoiceKey(key) ? 'browser' : 'site';
      state.tts.edgeVoice = key;
      if (els.autoSpeakToggle) els.autoSpeakToggle.checked = state.tts.auto;
      if (els.ttsVoiceSelect) els.ttsVoiceSelect.value = state.tts.voiceKey;
      if (els.ttsRateRange) els.ttsRateRange.value = String(state.tts.playbackRate);
      if (els.ttsRateLabel) els.ttsRateLabel.textContent = Number(state.tts.playbackRate).toFixed(2).replace(/\.00$/,'.0').replace(/0$/,'') + 'x';
    }
  }

  async function warmOfflineCache() {
    // Extra safety: cache core files from page too (helps even before SW controls page)
    if (!('caches' in window)) return;
    try {
      const cache = await caches.open('qudurat-v15');
      const assets = ['./', './index.html', './style.css', './app.js', './manifest.webmanifest', './icon.svg', './questions.json', './data/questions.json', './new_questions.json', './data/new_questions.json', './sections_map.json', './data/sections_map.json', './speech_text.json', './data/speech_text.json'];
      await Promise.allSettled(assets.map(async (url) => {
        const existing = await cache.match(url, { ignoreSearch: true });
        if (existing) return;
        const res = await fetch(url, { cache: 'default' });
        if (res && res.ok) await cache.put(url, res.clone());
      }));
    } catch (e) {
      console.warn('warmOfflineCache failed', e);
    }
  }

  function showUpdateBar(worker) {
    state.updateWorker = worker || state.updateWorker;
    if (els.updateBar) els.updateBar.classList.remove('hidden');
    setSaveStatus('تحديث الموقع متوفر — اضغط "تحديث الموقع" فوق.');
  }

  // Deletes only this app's cache buckets (qudurat-v3, qudurat-v4, ...).
  // localStorage / progress.json are never touched here.
  async function clearQuduratCaches() {
    if (!('caches' in window)) return 0;
    try {
      const keys = await caches.keys();
      const targets = keys.filter(k => String(k).startsWith('qudurat-'));
      await Promise.all(targets.map(k => caches.delete(k).catch(() => false)));
      return targets.length;
    } catch (e) {
      console.warn('cache clear failed', e);
      return 0;
    }
  }

  function reloadToLatest() {
    if (state.reloading) return;
    state.reloading = true;
    location.reload();
  }

  async function refreshSiteNow() {
    if (els.updateBtn) {
      els.updateBtn.disabled = true;
      els.updateBtn.textContent = 'جارٍ التحديث...';
    }
    await clearQuduratCaches();
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg) {
          const installing = reg.installing && reg.installing.state === 'installed' ? reg.installing : null;
          const worker = state.updateWorker || reg.waiting || installing;
          if (worker) worker.postMessage({ type: 'SKIP_WAITING' });
          else {
            await reg.update().catch(() => {});
            if (reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' });
          }
        }
      }
    } catch (e) {
      console.warn('update activation failed', e);
    }
    // If controllerchange does not fire (no SW), fall back to a plain reload.
    setTimeout(reloadToLatest, 300);
  }

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    const isLocalhost = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
    if (location.protocol !== 'https:' && !isLocalhost) return;

    const doRegister = async () => {
      try {
        const hadController = !!navigator.serviceWorker.controller;
        const reg = await navigator.serviceWorker.register('./sw.js', { scope: './' });
        console.log('SW registered', reg.scope);

        // A waiting worker means new files are ready. Don't switch pages
        // automatically; progress is already saved locally.
        if (reg.waiting) showUpdateBar(reg.waiting);
        reg.addEventListener('updatefound', () => {
          const nw = reg.installing;
          if (!nw) return;
          nw.addEventListener('statechange', () => {
            if (nw.state === 'installed' && navigator.serviceWorker.controller) {
              showUpdateBar(nw);
            } else if (nw.state === 'installed') {
              setSaveStatus('تم حفظ الموقع للعمل بدون إنترنت ✅');
            }
          });
        });

        if (hadController) setSaveStatus('جاهز للعمل بدون إنترنت ✅');
        navigator.serviceWorker.addEventListener('controllerchange', () => {
          setSaveStatus('جاهز للعمل بدون إنترنت ✅');
          if (state.updateWorker) {
            state.updateWorker = null;
            if (els.updateBar) els.updateBar.classList.add('hidden');
            reloadToLatest();
          }
        });

        // Ask SW to precache everything now
        if (navigator.serviceWorker.controller) {
          navigator.serviceWorker.controller.postMessage({ type: 'PRECACHE' });
        } else {
          // first install: wait a bit then warm cache from page as fallback
          setTimeout(() => { warmOfflineCache(); }, 1500);
        }
      } catch (e) {
        console.warn('SW register failed', e);
      }
    };

    // register ASAP (don't wait only for load; but load is safe too)
    doRegister();
    window.addEventListener('load', () => { warmOfflineCache(); });
  }

  function setSaveStatus(msg) {
    if (els.saveStatus) els.saveStatus.textContent = msg;
  }
  // ---------- Review page ----------
  function getReviewEntries() {
    const byId = new Map(visibleQuestions().map(q => [q._id, q]));
    const entries = [];
    for (const [qid, r] of Object.entries(state.reviews || {})) {
      if (!r || !r.inReview) continue;
      const q = byId.get(qid);
      if (!q) continue; // question removed from bank; keep in storage but don't show
      entries.push({ q, r });
    }
    // sort by lastAt desc
    entries.sort((a,b) => (Date.parse(b.r.lastAt||b.r.addedAt||0)||0) - (Date.parse(a.r.lastAt||a.r.addedAt||0)||0));
    return entries;
  }

  function showReviewPage() {
    stopTimer(); stopSpeak();
    els.questionView.classList.add('hidden');
    els.resultView.classList.add('hidden');
    els.emptyState.classList.add('hidden');
    els.reviewPanel.style.display = '';
    els.pageTitle.textContent = 'منطقة الأخطاء';
    els.pageSubtitle.textContent = 'أي سؤال غلطت فيه أو علّمته يدخل هنا. المحاولات محفوظة ولا يُحذف شيء تلقائيًا.';
    renderReviewPage();
  }

  function hideReviewPage() {
    els.reviewPanel.style.display = 'none';
  }

  function renderReviewPage() {
    if (!els.reviewPanel) return;
    const entries = getMistakeEntries(); // {q,m,stats}
    const wrong = entries.filter(e=>e.m.reasons?.wrong).length;
    const unsure = entries.filter(e=>e.m.reasons?.unsure).length;
    const manual = entries.filter(e=>e.m.reasons?.manual).length;
    const anyWrong = entries.filter(e=>e.stats.wrong > 0).length;
    if (els.reviewStats) {
      els.reviewStats.innerHTML = `
        <div class="rstat"><span class="num">${entries.length}</span><span class="lbl">الكل</span></div>
        <div class="rstat"><span class="num">${wrong}</span><span class="lbl">سبب: غلط</span></div>
        <div class="rstat"><span class="num">${unsure}</span><span class="lbl">مو متأكد</span></div>
        <div class="rstat"><span class="num">${manual}</span><span class="lbl">علّمته</span></div>
        <div class="rstat"><span class="num">${anyWrong}</span><span class="lbl">غلط بأي محاولة</span></div>`;
    }
    if (els.reviewCountInfo) els.reviewCountInfo.textContent = `${entries.length} سؤال`;

    const tests = Array.from(new Map(entries.map(e => [testKey(e.q), testLabel(e.q)])).entries()).sort((a,b)=>a[1].localeCompare(b[1],'ar'));
    const types = Array.from(new Set(entries.map(e => e.q._kind || e.q.type || 'غير مصنف'))).sort((a,b)=>a.localeCompare(b,'ar'));
    if (els.reviewFilterTest) {
      const cur = els.reviewFilterTest.value || 'all';
      els.reviewFilterTest.innerHTML = '<option value="all">كل الاختبارات</option>' + tests.map(([k,l])=>`<option value="${esc(k)}">${esc(l)}</option>`).join('');
      if (Array.from(els.reviewFilterTest.options).some(o=>o.value===cur)) els.reviewFilterTest.value = cur;
    }
    if (els.reviewFilterType) {
      const cur = els.reviewFilterType.value || 'all';
      els.reviewFilterType.innerHTML = '<option value="all">الكل</option>' + types.map(t=>`<option value="${esc(t)}">${esc(t)}</option>`).join('');
      if (Array.from(els.reviewFilterType.options).some(o=>o.value===cur)) els.reviewFilterType.value = cur;
    }

    const filtered = filterMistakeEntries(entries);

    // keep selection only for visible items? no, keep global; but "select all filtered" acts on filtered.
    if (els.startReviewSessionBtn) els.startReviewSessionBtn.disabled = filtered.length === 0;

    if (!filtered.length) {
      els.reviewList.innerHTML = '<div class="muted">لا توجد أسئلة مطابقة للفلتر.</div>';
      return;
    }

    els.reviewList.innerHTML = filtered.map(({q,m,stats}) => {
      const labels = reviewReasonLabels(m);
      const why = labels.join('، ') || '—';
      const checked = !!state.selectedMistakeIds[q._id];
      const seq = resultSeq(stats.list || getQuestionAttempts(q._id), 12);
      const last = stats.last;
      const lastRes = last ? (last.correct === true ? 'صح' : (last.correct === false ? 'غلط' : 'غير مُصحح')) : '—';
      return `
        <div class="q-list-item review-item" data-qid="${esc(q._id)}">
          <div class="qli-top">
            <label class="mistake-check"><input type="checkbox" data-select-qid="${esc(q._id)}" ${checked ? 'checked' : ''}> <span>حدد</span></label>
            <span class="qli-num">${esc(testLabel(q))} — سؤال ${esc(q.question_number ?? '؟')}</span>
            <span class="qli-type">${esc(sectionLabel(q))} · ${esc(q._kind || q.type || 'غير مصنف')}</span>
          </div>
          <div class="qli-text">${esc((q.question && String(q.question).trim()) ? q.question : 'نص السؤال غير موجود في المصدر')}</div>
          <div class="qli-status">
            <span class="status-bad">سبب: ${esc(why)}</span>
            <span class="muted tiny">محاولات ${stats.total} · صح ${stats.correct} · غلط ${stats.wrong}</span>
            <span class="muted tiny">آخر نتيجة: ${esc(lastRes)}</span>
          </div>
          <div class="attempt-seq" title="سلسلة النتائج (من الأقدم للأحدث)">${esc(seq || '—')}</div>
          <div class="attempt-meta muted tiny">أول محاولة: ${esc(fmtDt(stats.first?.at))} · آخر محاولة: ${esc(fmtDt(stats.last?.at))} · آخر مرة: ${esc(fmtDt(m.lastAt || stats.lastAt))}</div>
          <div class="review-item-actions">
            <button class="btn ghost small-btn" data-action="open" data-qid="${esc(q._id)}">افتح</button>
            <button class="btn ghost small-btn" data-action="history" data-qid="${esc(q._id)}">سجل المحاولات</button>
            <button class="btn ghost small-btn danger-ghost" data-action="remove" data-qid="${esc(q._id)}">شيله من الأخطاء</button>
          </div>
          <div class="attempt-history hidden" id="hist-${esc(q._id)}"></div>
        </div>`;
    }).join('');

    els.reviewList.querySelectorAll('[data-action="open"]').forEach(btn => {
      btn.addEventListener('click', () => openQuestionById(btn.getAttribute('data-qid')));
    });
    els.reviewList.querySelectorAll('[data-action="remove"]').forEach(btn => {
      btn.addEventListener('click', () => {
        const qid = btn.getAttribute('data-qid');
        removeFromMistakes(qid);
        delete state.selectedMistakeIds[qid];
        persistPosition();
        renderReviewPage();
        renderQuestionList();
        const cur = currentQuestion(); if (cur && cur._id === qid) renderReviewControls(cur);
      });
    });
    els.reviewList.querySelectorAll('[data-action="history"]').forEach(btn => {
      btn.addEventListener('click', () => toggleAttemptHistory(btn.getAttribute('data-qid')));
    });
    els.reviewList.querySelectorAll('[data-select-qid]').forEach(cb => {
      cb.addEventListener('change', () => {
        const qid = cb.getAttribute('data-select-qid');
        if (cb.checked) state.selectedMistakeIds[qid] = true;
        else delete state.selectedMistakeIds[qid];
      });
    });
  }

  function getMistakeEntries() {
    const byId = new Map(visibleQuestions().map(q => [q._id, q]));
    const entries = [];
    for (const [qid, m] of Object.entries(state.mistakes || {})) {
      if (!m || !m.inMistakes) continue;
      const q = byId.get(qid);
      if (!q) continue;
      const list = getQuestionAttempts(qid);
      const s = getAttemptStats(qid);
      s.list = list;
      entries.push({ q, m, stats: s });
    }
    entries.sort((a,b) => (Date.parse(b.m.lastAt||b.stats.lastAt||0)||0) - (Date.parse(a.m.lastAt||a.stats.lastAt||0)||0));
    return entries;
  }

  function filterMistakeEntries(entries) {
    const reasonF = els.reviewFilterReason?.value || 'all';
    const testF = els.reviewFilterTest?.value || 'all';
    const typeF = els.reviewFilterType?.value || 'all';
    const wrongMin = els.reviewFilterWrongCount?.value || 'all';
    const lastF = els.reviewFilterLastResult?.value || 'all';
    return entries.filter(e => {
      if (testF !== 'all' && testKey(e.q) !== testF) return false;
      if (typeF !== 'all' && (e.q._kind || e.q.type || 'غير مصنف') !== typeF) return false;
      if (reasonF === 'wrong' && !e.m.reasons?.wrong) return false;
      if (reasonF === 'unsure' && !e.m.reasons?.unsure) return false;
      if (reasonF === 'manual' && !e.m.reasons?.manual) return false;
      if (reasonF === 'any_error' && !(e.stats.wrong > 0)) return false;
      if (wrongMin !== 'all' && e.stats.wrong < Number(wrongMin)) return false;
      const last = e.stats.last;
      if (lastF === 'wrong' && !(last && last.correct === false)) return false;
      if (lastF === 'correct' && !(last && last.correct === true)) return false;
      if (lastF === 'any_wrong' && !(e.stats.wrong > 0)) return false;
      if (lastF === 'wrong_gt1' && !(e.stats.wrong > 1)) return false;
      return true;
    });
  }

  function toggleAttemptHistory(qid) {
    const box = document.getElementById('hist-' + CSS.escape(qid));
    if (!box) return;
    if (!box.classList.contains('hidden')) { box.classList.add('hidden'); box.innerHTML=''; return; }
    const list = getQuestionAttempts(qid);
    if (!list.length) { box.innerHTML = '<div class="muted small">لا توجد محاولات مسجلة.</div>'; box.classList.remove('hidden'); return; }
    box.innerHTML = `
      <div class="attempt-history-inner">
        <div class="attempt-history-title">سجل المحاولات (${list.length})</div>
        <div class="attempt-history-list">
          ${list.map(a => {
            const res = a.correct === true ? '✓ صح' : (a.correct === false ? '✗ غلط' : '• غير مُصحح');
            const cls = a.correct === true ? 'is-correct' : (a.correct === false ? 'is-wrong' : 'is-neutral');
            const dur = (typeof a.durationMs === 'number') ? ` · ${Math.round(a.durationMs/1000)}ث` : '';
            return `<div class="attempt-row ${cls}">
              <span class="attempt-n">#${a.n}</span>
              <span class="attempt-res">${res}</span>
              <span class="attempt-choice">اختيارك: ${esc(a.choice ?? '—')}</span>
              <span class="attempt-mode">${esc(modeLabel(a.mode))}</span>
              <span class="attempt-date">${esc(fmtDt(a.at))}${dur}</span>
              <span class="attempt-sid muted">جلسة: ${esc((a.sessionId||'—').slice(-8))}</span>
            </div>`;
          }).join('')}
        </div>
      </div>`;
    box.classList.remove('hidden');
  }

  function openQuestionById(qid) {
    const q = visibleQuestions().find(x => x._id === qid);
    if (!q) return;
    const g = getGroups().find(x => x.questions.some(y => y._id === qid));
    const qs = g ? g.questions : [q];
    state.selectedTestKey = g ? g.key : testKey(q);
    renderTestsList(); renderQuestionList();
    const idx = qs.findIndex(x => x._id === qid);
    hideReviewPage();
    state.blankReopenQids.add(qid);
    startSession('learn', qs, idx >= 0 ? idx : 0);
  }

  function startMistakesSessionFromSelection() {
    const entries = getMistakeEntries();
    const filtered = filterMistakeEntries(entries);
    const selected = filtered.filter(e => state.selectedMistakeIds[e.q._id]);
    let picked = selected.length ? selected : filtered;
    if (!picked.length) { alert('ما فيه أسئلة مطابقة للفلتر.'); return; }
    let qs = picked.map(e => e.q);
    const order = els.reviewOrder?.value || 'normal';
    if (order === 'random') {
      qs = qs.slice().sort(() => Math.random() - 0.5);
    }
    hideReviewPage();
    qs.forEach(q => state.blankReopenQids.add(q._id));
    startSession('learn', qs, 0);
    state.session.mode = 'mistakes'; // label for session
    state.session.source = 'mistakes';
    els.pageTitle.textContent = 'جلسة حل (الأخطاء)';
    els.pageSubtitle.textContent = `حل ${qs.length} سؤال (${selected.length ? 'المحدد' : 'المفلتر'}${order==='random' ? '، عشوائي' : ''}).`;
  }

  // ---------- Interactions ----------
  function onChoose(label) {
    const q = currentQuestion();
    if (!q) return;
    state.blankReopenQids.delete(q._id);
    const a = activeAnswer(q._id) || {};
    if (state.hiddenAnswers && state.hiddenAnswers.delete(q._id)) {
      // answering a hidden question makes the new answer visible
    }
    // in test mode after finish, ignore
    if (state.mode === 'test' && state.session?.finished) return;
    // allow multiple attempts (each is recorded). In test mode block after finish only.

    stopSpeak(); // stop reading when user picks an option
    const now = Date.now();
    const durationMs = (state._qShownAt ? Math.max(0, now - state._qShownAt) : null);
    state._qShownAt = now; // prevent double timing oddities
    const graded = q._hasAnswer;
    const correct = graded ? (label === q.correct_answer) : null;
    // record attempt (NEVER overwrite previous attempts)
    const sessionMode = (state.session?.source === 'mistakes') ? 'mistakes' : (state.session?.mode || state.mode);
    recordAttempt(q, label, { mode: sessionMode, durationMs, sessionId: state.session?.id || null });
    // keep answers as summary of last attempt (compat)
    state.answers[q._id] = {
      choice: label,
      correct: correct,
      graded: graded,
      revealed: state.mode === 'flash' ? !!a.revealed : true,
      at: nowIso(),
      attempt: (getQuestionAttempts(q._id).slice(-1)[0]?.n || 1),
    };
    persistPosition();
    renderStats();
    renderTestsList();
    renderQuestionList();
    renderQuestion();
    renderReviewPage();
  }

  function renderUserAnswerPicker(q) {
    if (!els.userAnswerPicker) return;
    els.userAnswerPicker.innerHTML = '';
    if (!q || q._hasAnswer || !q.options.length) {
      els.userAnswerPicker.classList.add('hidden');
      return;
    }
    displayOptions(q).forEach((opt) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = `${opt.label} — ${opt.text}`;
      b.addEventListener('click', () => saveUserAnswer(q, opt.label));
      els.userAnswerPicker.appendChild(b);
    });
    els.userAnswerPicker.classList.remove('hidden');
  }

  function saveUserAnswer(q, label) {
    if (!q || q._hasAnswer) return;
    state.userAnswers[q._id] = { choice: String(label), at: nowIso(), source: 'من المستخدم' };
    saveUserAnswers();
    applySectionOverlay();
    const fresh = state.allQuestions.find(x => x._id === q._id);
    if (fresh && state.questions[state.index] && state.questions[state.index]._id === q._id) {
      state.questions[state.index] = fresh;
    }
    persistPosition();
    renderStats();
    renderTestsList();
    renderQuestionList();
    renderQuestion();
  }

  function exportUserAnswers() {
    const payload = {
      app: 'qudurat-user-answers', version: 1, exportedAt: nowIso(),
      id_alias_version: ID_ALIAS_VERSION,
      note: 'إجابات حددها المستخدم على هذا الجهاز فقط — لا تُكتب إلى questions.json',
      user_answers: state.userAnswers || {},
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `qudurat-user-answers-${new Date().toISOString().replace(/[:.]/g,'-')}.json`;
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 0);
  }

  async function importUserAnswers(file) {
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      const incoming = data && (data.user_answers || data.answers);
      if (!incoming || typeof incoming !== 'object') throw new Error('الملف لا يحتوي على إجابات المستخدم');
      let n = 0;
      const isCurrentAliasVersion = data && data.id_alias_version === ID_ALIAS_VERSION;
      for (const [rawQid, v] of Object.entries(incoming)) {
        const qid = isCurrentAliasVersion ? rawQid : aliasQid(rawQid);
        const choice = v && (v.choice ?? v.answer ?? v.label);
        if (!qid || choice == null || state.userAnswers[qid]) continue; // additive: never replace existing
        state.userAnswers[qid] = { choice: String(choice), at: (v && v.at) || nowIso(), source: 'من المستخدم' };
        n++;
      }
      saveUserAnswers();
      applySectionOverlay();
      renderStats(); renderTestsList(); renderQuestionList(); renderQuestion();
      alert(`تم استيراد ${n} إجابة جديدة من المستخدم. إجاباتك الحالية وتقدمك لم يتغيرا.`);
    } catch (e) {
      alert('تعذر استيراد الملف: ' + (e.message || e));
    }
  }

  function toggleUnsureForCurrent() {
    const q = currentQuestion(); if (!q) return;
    const m = ensureMistake(q._id);
    const willMark = !m.reasons.unsure;
    if (willMark) {
      markMistake(q._id, 'unsure');
    } else {
      unmarkMistakeReason(q._id, 'unsure');
    }
    persistPosition();
    renderReviewControls(q);
    renderReviewPage();
  }

  function toggleManualReviewForCurrent() {
    const q = currentQuestion(); if (!q) return;
    const m = ensureMistake(q._id);
    const willMark = !m.reasons.manual;
    if (willMark) {
      markMistake(q._id, 'manual');
    } else {
      unmarkMistakeReason(q._id, 'manual');
    }
    persistPosition();
    renderReviewControls(q);
    renderReviewPage();
  }

  function removeCurrentFromMistakes() {
    const q = currentQuestion(); if (!q) return;
    removeFromMistakes(q._id);
    persistPosition();
    renderReviewControls(q);
    renderReviewPage();
    renderQuestionList();
  }

  function goNext() {
    stopSpeak();
    if (!state.questions.length) return;
    if (state.index >= state.questions.length - 1) {
      if (state.mode === 'test' && !state.session?.finished) {
        finishSession('تم إنهاء الاختبار.');
      } else {
        finishSession('انتهت الجلسة.');
      }
      return;
    }
    state.index += 1;
    if (state.session) state.session.index = state.index;
    renderQuestion();
    persistPosition();
    maybeAutoSpeak();
  }

  function goPrev() {
    stopSpeak();
    if (state.index <= 0) return;
    state.index -= 1;
    if (state.session) state.session.index = state.index;
    renderQuestion();
    persistPosition();
    maybeAutoSpeak();
  }

  function toggleReveal() {
    const q = currentQuestion();
    if (!q) return;
    const a = activeAnswer(q._id) || { choice: null, correct: null, graded: q._hasAnswer, at: nowIso() };
    a.revealed = !a.revealed;
    a.at = nowIso();
    state.answers[q._id] = a;
    persistPosition();
    renderQuestion();
  }

  function finishSession(reason) {
    stopSpeak();
    stopTimer();
    if (state.session) state.session.finished = true;
    // compute results
    const total = state.questions.length;
    let answered = 0, correct = 0, wrong = 0, ungraded = 0, unanswered = 0;
    for (const q of state.questions) {
      const a = activeAnswer(q._id);
      if (!a || a.choice == null) { unanswered++; continue; }
      answered++;
      if (!q._hasAnswer) { ungraded++; continue; }
      if (a.choice === q.correct_answer) correct++; else wrong++;
    }

    const gradable = total - state.questions.filter(q => !q._hasAnswer).length;
    const pct = gradable ? Math.round((correct / gradable) * 100) : 0;

    els.questionView.classList.add('hidden');
    els.resultView.classList.remove('hidden');
    els.resultTitle.textContent = reason || 'نتيجة الجلسة';
    els.resultSummary.textContent = `أجبت على ${answered} من ${total}. ${ungraded ? `(${ungraded} سؤال بدون إجابة مؤكدة — وتشمل ما له جواب غير مؤكد من المصدر — لم يُحتسب ضمن التصحيح).` : ''}`;
    els.resultGrid.innerHTML = `
      <div class="result-card"><div class="label">الإجمالي</div><div class="value">${total}</div></div>
      <div class="result-card"><div class="label">صحيح</div><div class="value">${correct}</div></div>
      <div class="result-card"><div class="label">خطأ</div><div class="value">${wrong}</div></div>
      <div class="result-card"><div class="label">النسبة (مما له جواب)</div><div class="value">${pct}%</div></div>
    `;
    persistPosition();
    renderStats();
    renderTestsList();
    renderQuestionList();
  }

  function reviewWrong() {
    const wrongQs = state.questions.filter(q => {
      const a = activeAnswer(q._id);
      return a && a.choice != null && q._hasAnswer && a.choice !== q.correct_answer;
    });
    if (!wrongQs.length) {
      alert('ما فيه أخطاء تراجعها في هذه الجلسة (أو الأسئلة بدون إجابة مؤكدة / بجواب غير مؤكد).');
      return;
    }
    wrongQs.forEach(q => state.blankReopenQids.add(q._id));
    startSession('learn', wrongQs, 0);
  }

  function showEmpty() {
    stopTimer();
    stopSpeak();
    hideReviewPage();
    if (els.noAnswerPanel) els.noAnswerPanel.style.display = 'none';
    if (els.questionListPanel) els.questionListPanel.style.display = '';
    els.questionView.classList.add('hidden');
    els.resultView.classList.add('hidden');
    els.emptyState.classList.remove('hidden');
  }

  function endSession() {
    if (state.mode === 'test' && state.session && !state.session.finished) {
      if (!confirm('إنهاء الاختبار وعرض النتيجة؟')) return;
      finishSession('تم إنهاء الاختبار.');
      return;
    }
    showEmpty();
    persistPosition();
  }

  function continueWhereLeft() {
    const prog = loadLocalProgress();
    const pos = prog && prog.last_position;
    if (!pos || !Array.isArray(pos.questionIds) || !pos.questionIds.length) {
      // fallback: first unanswered
      const first = firstUnanswered();
      if (first) {
        const g = getGroups().find(x => x.questions.some(y => y._id === first.q._id));
        if (g) {
          state.selectedTestKey = g.key;
          renderTestsList();
          renderQuestionList();
          startSession('learn', g.questions, first.index);
        }
      } else {
        alert('ما فيه موضع محفوظ بعد. اختر اختبارًا للبدء.');
      }
      return;
    }
    // rebuild questions list from ids, skipping hidden outside sections
    const byId = new Map(visibleQuestions().map(q => [q._id, q]));
    const qs = pos.questionIds.map(id => byId.get(id)).filter(Boolean);
    if (!qs.length) { alert('الموضع المحفوظ لا يطابق الأسئلة الحالية.'); return; }
    const g0 = qs[0] ? getGroups().find(x => x.questions.some(y => y._id === qs[0]._id)) : null;
    state.selectedTestKey = g0 ? g0.key : (pos.testKey || (qs[0] ? testKey(qs[0]) : null));
    renderTestsList();
    renderQuestionList();
    startSession(pos.mode || 'learn', qs, Math.min(pos.index || 0, qs.length - 1));
    // update page title
    const g = getGroups().find(x => x.key === state.selectedTestKey);
    if (g) {
      els.pageTitle.textContent = g.label;
      els.pageSubtitle.textContent = `متابعة من حيث وقفت. عدد الأسئلة: ${qs.length}`;
    }
  }

  function firstUnanswered() {
    for (const q of visibleQuestions()) {
      const a = activeAnswer(q._id);
      if (!a || a.choice == null) {
        // find index within its group
        const g = getGroups().find(x => x.questions.some(y => y._id === q._id));
        const idx = g ? g.questions.findIndex(x => x._id === q._id) : 0;
        return { q, index: Math.max(0, idx) };
      }
    }
    return null;
  }


  // ---------- Data / UI helpers ----------
  async function fetchQuestionArray(sources) {
    let lastErr = null;
    for (const src of sources) {
      try {
        const res = await fetch(src, { cache: (src.startsWith('/api') ? 'no-store' : 'default') });
        if (!res.ok) { lastErr = new Error('HTTP ' + res.status + ' (' + src + ')'); continue; }
        const data = await res.json();
        const arr = Array.isArray(data) ? data : (Array.isArray(data.questions) ? data.questions : []);
        if (!arr.length) { lastErr = new Error('ملف الأسئلة فارغ: ' + src); continue; }
        return arr;
      } catch (e) { lastErr = e; }
    }
    throw (lastErr || new Error('تعذر تحميل الأسئلة'));
  }

  async function fetchNewSetPayload(sources) {
    let lastErr = null;
    for (const src of sources) {
      try {
        const res = await fetch(src, { cache: 'default' });
        if (!res.ok) { lastErr = new Error('HTTP ' + res.status + ' (' + src + ')'); continue; }
        const data = await res.json();
        const arr = Array.isArray(data) ? data : (Array.isArray(data.questions) ? data.questions : []);
        if (!arr.length) { lastErr = new Error('ملف الأسئلة فارغ: ' + src); continue; }
        return { questions: arr, idAliases: (data && data.id_aliases && typeof data.id_aliases === 'object') ? data.id_aliases : {} };
      } catch (e) { lastErr = e; }
    }
    throw (lastErr || new Error('تعذر تحميل الأسئلة الجديدة'));
  }

  async function loadQuestions() {
    // Works for local python server AND static hosting (GitHub Pages/Netlify) AND offline (service worker/cache).
    // Old kept questions stay first; new_questions.json is appended below them (additive, optional if missing).
    const oldArr = await fetchQuestionArray(['./questions.json', './data/questions.json', '/data/questions.json', '/api/questions']);
    let newArr = [];
    state.idAliases = {};
    try {
      const newPayload = await fetchNewSetPayload(['./new_questions.json', './data/new_questions.json', '/data/new_questions.json']);
      newArr = newPayload.questions;
      state.idAliases = newPayload.idAliases || {};
    } catch (e) {
      console.warn('new_questions.json not loaded:', e);
    }
    state.allQuestions = oldArr.map(normalizeQuestion).concat(newArr.map(normalizeQuestion));
    applySectionOverlay();
    // rebuild filteredByTest reference
    if (state.selectedTestKey) {
      const g = getGroups().find(x => x.key === state.selectedTestKey);
      state.filteredByTest = g ? g.questions : [];
    }
  }

  // Original order restored: each file/test (its 10 sections) stays together.
  // Hidden outside sections are filtered out before grouping.
  // New set groups are appended below all old kept groups.
  function getGroups() {
    const map = new Map();
    for (const q of visibleQuestions()) {
      const k = testKey(q);
      if (!map.has(k)) map.set(k, {
        key: k,
        label: testLabel(q),
        questions: [],
        test: q._test,
        model: q._model,
        range: q.model_range || null,
        isNew: isNewSet(q),
        batch: isNewSet(q) ? Number(q.batch_index ?? 999) : null,
      });
      map.get(k).questions.push(q);
    }
    const groups = Array.from(map.values());
    groups.sort((a,b) => {
      if (!!a.isNew !== !!b.isNew) return a.isNew ? 1 : -1;
      if (a.isNew) {
        const ba = Number(a.batch ?? 999), bb = Number(b.batch ?? 999);
        if (ba !== bb) return ba - bb;
        return String(a.label || '').localeCompare(String(b.label || ''), 'ar');
      }
      const ta = Number(a.test ?? 999), tb = Number(b.test ?? 999);
      if (ta !== tb) return ta - tb;
      const ma = Number(a.model ?? 999), mb = Number(b.model ?? 999);
      if (ma !== mb) return ma - mb;
      return String(a.range||'').localeCompare(String(b.range||''), 'ar');
    });
    for (const g of groups) {
      if (g.isNew) g.questions.sort((a,b)=>(Number(a.global_order??999999)-Number(b.global_order??999999)));
      else g.questions.sort((a,b)=>(Number(a.question_number??999999)-Number(b.question_number??999999)));
    }
    return groups;
  }

  // ---------- Retake / hide / clear answers ----------
  function questionsHaveProgress(qs) {
    return (qs || []).some(q => {
      const a = state.answers[q._id];
      return isAnswerHidden(q._id) || (a && a.choice != null) || (Array.isArray(state.attemptsByQid[q._id]) && state.attemptsByQid[q._id].length > 0);
    });
  }
  function rerenderAfterAnswerChange() {
    renderStats();
    renderTestsList();
    renderQuestionList();
    renderReviewPage();
    if (!els.questionView.classList.contains('hidden')) renderQuestion();
  }
  function hideAnswersForQuestions(qs) {
    let count = 0;
    for (const q of qs || []) {
      if (!questionsHaveProgress([q])) continue;
      if (!state.hiddenAnswers.has(q._id)) { state.hiddenAnswers.add(q._id); count++; }
    }
    saveLocalProgress();
    rerenderAfterAnswerChange();
    return count;
  }
  function unhideAnswersForQuestions(qs) {
    let count = 0;
    for (const q of qs || []) {
      if (state.hiddenAnswers.delete(q._id)) count++;
    }
    saveLocalProgress();
    rerenderAfterAnswerChange();
    return count;
  }
  function clearAnswersForQuestions(qs) {
    let count = 0;
    for (const q of qs || []) {
      const qid = q._id;
      if (state.answers[qid]) { delete state.answers[qid]; count++; }
      if (state.attemptsByQid[qid]) { delete state.attemptsByQid[qid]; count++; }
      if (state.reviews && state.reviews[qid]) delete state.reviews[qid];
      state.hiddenAnswers.delete(qid);
      state.blankReopenQids.delete(qid);
    }
    saveLocalProgress();
    rerenderAfterAnswerChange();
    return count;
  }
  function updateTestAnswerControls() {
    const g = getGroups().find(x => x.key === state.selectedTestKey);
    const qs = g ? g.questions : [];
    const activeAnswered = qs.filter(q => { const a = activeAnswer(q._id); return a && a.choice != null; }).length;
    const hiddenCount = qs.filter(q => isAnswerHidden(q._id)).length;
    const hasProgress = questionsHaveProgress(qs);
    if (els.retakeTestBtn) els.retakeTestBtn.disabled = !g || !hasProgress;
    if (els.clearTestBtn) els.clearTestBtn.disabled = !g || !hasProgress;
    if (els.unhideTestBtn) {
      els.unhideTestBtn.classList.toggle('hidden', hiddenCount === 0);
      els.unhideTestBtn.disabled = hiddenCount === 0;
    }
    if (els.testAnswerState) {
      if (!g) els.testAnswerState.textContent = '';
      else {
        const parts = [`مُجاب ${activeAnswered} من ${qs.length}`];
        if (hiddenCount) parts.push(`مخفي ${hiddenCount}`);
        els.testAnswerState.textContent = parts.join(' · ');
      }
    }
  }
  function retakeCurrentTest() {
    const g = getGroups().find(x => x.key === state.selectedTestKey);
    if (!g || !g.questions.length) {
      alert('اختر اختبارًا أولًا من الشريط الجانبي.');
      return;
    }
    hideAnswersForQuestions(g.questions);
    const mode = state.mode === 'test' ? 'test' : (state.mode || 'learn');
    startSession(mode, g.questions, 0);
    setSaveStatus('تم إخفاء الإجابات القديمة وبدأ اختبار جديد. الإجابات القديمة محفوظة.');
  }
  function hideSelectedTestAnswers() {
    const g = getGroups().find(x => x.key === state.selectedTestKey);
    if (!g) { alert('اختر اختبارًا أولًا.'); return; }
    const n = hideAnswersForQuestions(g.questions);
    setSaveStatus(n ? `تم إخفاء إجابات الاختبار (${n} سؤالًا).` : 'لا توجد إجابات ظاهرة لإخفائها.');
  }
  function unhideSelectedTestAnswers() {
    const g = getGroups().find(x => x.key === state.selectedTestKey);
    if (!g) return;
    const n = unhideAnswersForQuestions(g.questions);
    setSaveStatus(`تم إرجاع ${n} إجابة مخفية.`);
  }
  function clearSelectedTestAnswers() {
    const g = getGroups().find(x => x.key === state.selectedTestKey);
    if (!g) { alert('اختر اختبارًا أولًا.'); return; }
    if (!questionsHaveProgress(g.questions)) { alert('لا توجد إجابات أو محاولات محفوظة لهذا الاختبار.'); return; }
    if (!confirm(`سيتم مسح إجابات ومحاولات هذا الاختبار نهائيًا (${g.label}). تبقى منطقة الأخطاء كما هي. متابعة؟`)) return;
    clearAnswersForQuestions(g.questions);
    setSaveStatus('تم مسح إجابات ومحاولات الاختبار المحدد.');
  }
  function hideAllAnswersAction() {
    const qs = visibleQuestions();
    const n = hideAnswersForQuestions(qs);
    setSaveStatus(n ? `تم إخفاء إجابات كل الاختبارات (${n} سؤالًا).` : 'لا توجد إجابات ظاهرة لإخفائها.');
  }
  function unhideAllAnswersAction() {
    const n = unhideAnswersForQuestions(visibleQuestions());
    setSaveStatus(`تم إرجاع ${n} إجابة مخفية.`);
  }
  function clearAllAnswersAction() {
    if (!confirm('سيتم مسح كل الإجابات والمحاولات المحفوظة لكل الأسئلة نهائيًا. تبقى منطقة الأخطاء كما هي. يُفضّل تنزيل نسخة احتياطية أولًا. متابعة؟')) return;
    state.answers = {};
    state.attemptsByQid = {};
    state.reviews = {};
    state.hiddenAnswers.clear();
    state.blankReopenQids.clear();
    saveLocalProgress();
    rerenderAfterAnswerChange();
    setSaveStatus('تم مسح كل الإجابات والمحاولات المحفوظة.');
  }

  function renderTestsList() {
    const groups = getGroups();
    if (!groups.length) {
      if (els.testsList) els.testsList.innerHTML = '<div class="muted small">لا توجد اختبارات.</div>';
      return;
    }
    if (!els.testsList) return;
    const renderBtn = g => {
      const answered = g.questions.filter(q => { const a = activeAnswer(q._id); return a && a.choice != null; }).length;
      const active = state.selectedTestKey === g.key ? 'active' : '';
      return `
        <button class="test-item ${active}" data-test-key="${esc(g.key)}">
          <span class="test-item-title">${esc(g.label)}</span>
          <span class="test-item-meta">${answered}/${g.questions.length}</span>
        </button>`;
    };
    const oldGroups = groups.filter(g => !g.isNew);
    const newGroups = groups.filter(g => g.isNew);
    const divider = newGroups.length
      ? '<div class="tests-divider" role="separator" aria-label="فاصل الأسئلة الجديدة"><span>أسئلة جديدة</span></div>'
      : '';
    els.testsList.innerHTML = oldGroups.map(renderBtn).join('') + divider + newGroups.map(renderBtn).join('');
    els.testsList.querySelectorAll('[data-test-key]').forEach(btn => {
      btn.addEventListener('click', () => selectTest(btn.getAttribute('data-test-key')));
    });
  }

  function renderStats() {
    const visible = visibleQuestions();
    const total = visible.length;
    const visibleIds = new Set(visible.map(q => q._id));
    const answered = Object.keys(state.answers || {}).filter(k => visibleIds.has(k) && !isAnswerHidden(k) && state.answers[k] && state.answers[k].choice != null).length;
    let correct = 0;
    for (const q of visible) {
      const a = activeAnswer(q._id);
      if (a && a.choice != null && q._hasAnswer && a.choice === q.correct_answer) correct++;
    }
    const breakdown = unconfirmedBreakdown(visible);
    const noAnswer = breakdown.unconfirmed;
    if (els.statTotal) els.statTotal.textContent = String(total);
    if (els.statAnswered) els.statAnswered.textContent = String(answered);
    if (els.statCorrect) els.statCorrect.textContent = String(correct);
    if (els.statNoAnswer) els.statNoAnswer.textContent = String(noAnswer);
    if (els.statNoAnswerBreakdown) {
      els.statNoAnswerBreakdown.innerHTML = typeBreakdownChipsHtml(breakdown.counts, { compact: true, showZero: false });
    }
    if (els.noAnswerBtnCount) els.noAnswerBtnCount.textContent = `(${noAnswer})`;
    renderUnconfirmedBreakdown(visible, breakdown);
    if (els.globalProgressPill) els.globalProgressPill.textContent = `${answered} / ${total} مُجاب`;
    updateTestAnswerControls();
  }

  function renderQuestionList() {
    const g = getGroups().find(x => x.key === state.selectedTestKey);
    if (!g) {
      els.selectedTestInfo.textContent = 'لم يتم اختيار اختبار';
      els.questionList.innerHTML = '<div class="muted">اختر اختبارًا من الشريط الجانبي.</div>';
      updateTestAnswerControls();
      return;
    }
    els.selectedTestInfo.textContent = `${g.label} — ${g.questions.length} سؤال`;
    els.questionList.innerHTML = g.questions.map(q => {
      const a = activeAnswer(q._id);
      const wasHidden = isAnswerHidden(q._id) && !!(state.answers[q._id] && state.answers[q._id].choice != null);
      const m = state.mistakes[q._id];
      const inMistakes = m && m.inMistakes;
      const unconf = q._sourceUnconfirmedLabel
        ? `<span class="status-unconfirmed">جواب غير مؤكد (${esc(q._sourceUnconfirmedLabel)}) — ${esc(unconfirmedSourceName(q))}</span>`
        : '';
      let status = '<span class="status-neutral">لم يُجب</span>';
      if (wasHidden) status = '<span class="status-neutral">مخفي (لإعادة الحل)</span>';
      if (a && a.choice != null) {
        if (!q._hasAnswer) status = `<span class="status-neutral">محفوظ (${esc(a.choice)})</span>${unconf ? ' ' + unconf : ''}`;
        else if (a.choice === q.correct_answer) status = `<span class="status-good">صحيح (${esc(a.choice)})</span>`;
        else status = `<span class="status-bad">غلط (${esc(a.choice)})</span>`;
      } else if (!q._hasAnswer && !q._userAnswer) {
        status = q._sourceUnconfirmedLabel
          ? unconf
          : `<span class="status-none">${q._answerStatus === 5 ? 'لا يوجد جواب في المصدر' : 'بدون إجابة مؤكدة'}</span>`;
      } else if (unconf) {
        status = `${status} ${unconf}`;
      }
      const rev = inMistakes ? '<span class="status-bad" style="margin-inline-start:6px">• في الأخطاء</span>' : '';
      const active = (state.session && currentQuestion() && currentQuestion()._id === q._id) ? 'active' : '';
      const qtext = (q.question && String(q.question).trim()) ? q.question : 'نص السؤال غير موجود في المصدر';
      return `
        <button class="q-list-item ${active}" data-qid="${esc(q._id)}">
          <div class="qli-top">
            <span class="qli-num">سؤال ${esc(q.question_number ?? '؟')}</span>
            <span class="qli-type">${esc(sectionLabel(q))} · ${esc(q._kind || q.type || 'غير مصنف')}</span>
          </div>
          <div class="qli-text">${esc(qtext)}</div>
          <div class="qli-status">${status}${rev}</div>
        </button>`;
    }).join('');
    els.questionList.querySelectorAll('[data-qid]').forEach(btn => {
      btn.addEventListener('click', () => {
        const qid = btn.getAttribute('data-qid');
        const group = getGroups().find(x => x.key === state.selectedTestKey);
        if (!group) return;
        const idx = group.questions.findIndex(x => x._id === qid);
        startSession(state.mode || 'learn', group.questions, idx >= 0 ? idx : 0);
      });
    });
    updateTestAnswerControls();
  }

  function selectTest(key) {
    hideReviewPage();
    hideNoAnswerPage();
    state.selectedTestKey = key;
    const group = getGroups().find(g => g.key === key);
    state.filteredByTest = group ? group.questions : [];
    els.pageTitle.textContent = group ? group.label : 'الصفحة الرئيسية';
    els.pageSubtitle.textContent = group
      ? `اختر وضع المذاكرة ثم ابدأ. عدد الأسئلة: ${group.questions.length}`
      : 'اختر اختبارًا أو اضغط "كمّل من حيث وقفت".';
    renderTestsList();
    renderQuestionList();
    if (group && group.questions.length) {
      startSession(state.mode, group.questions, 0);
    }
  }

  function showNoAnswerPage() {
    hideReviewPage();
    els.questionView.classList.add('hidden');
    els.resultView.classList.add('hidden');
    els.emptyState.classList.add('hidden');
    if (els.questionListPanel) els.questionListPanel.style.display = 'none';
    if (els.noAnswerPanel) els.noAnswerPanel.style.display = '';
    renderNoAnswerPage();
  }
  function hideNoAnswerPage() {
    if (els.noAnswerPanel) els.noAnswerPanel.style.display = 'none';
    if (els.questionListPanel) els.questionListPanel.style.display = '';
  }
  function noAnswerBucket(q) {
    if (isNewSet(q)) {
      return {
        key: 'new:' + testKey(q),
        label: testLabel(q),
        isNew: true,
        order: Number(q.batch_index ?? 999),
      };
    }
    const t = q.test_number ?? '؟';
    return { key: 'old:t' + t, label: `اختبار ${t}`, isNew: false, order: Number(t) || 999 };
  }

  function renderNoAnswerPage() {
    if (!els.noAnswerList) return;
    const byBucket = new Map();
    for (const q of visibleQuestions()) {
      const b = noAnswerBucket(q);
      if (!byBucket.has(b.key)) byBucket.set(b.key, { ...b, all: [], missing: [] });
      byBucket.get(b.key).all.push(q);
      if (!q._hasAnswer && !q._userAnswer) byBucket.get(b.key).missing.push(q);
    }
    const entries = Array.from(byBucket.entries()).sort((a,b) => {
      if (a[1].isNew !== b[1].isNew) return a[1].isNew ? 1 : -1;
      return a[1].order - b[1].order;
    });
    const allMissing = entries.flatMap(e => e[1].missing);
    const total = allMissing.length;
    const missingCounts = unconfirmedBreakdown(allMissing).counts;
    const withUnconfirmed = total - (missingCounts.none || 0);
    const withoutSource = missingCounts.none || 0;
    const summaryChips = typeBreakdownChipsHtml(missingCounts, { compact: false, showZero: true });
    els.noAnswerList.innerHTML = `<div class="no-answer-summary">
      <div class="muted small" style="margin-bottom:6px">الإجمالي: ${total} سؤال — منها ${withUnconfirmed} بجواب غير مؤكد من المصدر (يظهر موسومًا بمصدره وغير معتمد للتصحيح)، و${withoutSource} بلا جواب في المصدر.</div>
      <div class="type-chip-row" id="noAnswerSummaryChips">${summaryChips}</div>
    </div>` + (entries.length ? entries.map(([key, v]) => {
      const cb = unconfirmedBreakdown(v.missing).counts;
      const groupChips = typeBreakdownChipsHtml(cb, { compact: true, showZero: false });
      return `
      <button class="test-item no-answer-item" data-no-answer-key="${esc(key)}">
        <span class="test-item-title">${esc(v.label)}</span>
        <span class="test-item-meta">${v.missing.length} من ${v.all.length}</span>
        <span class="type-chip-row">${groupChips}</span>
      </button>`;
    }).join('') : '<div class="muted">لا توجد أسئلة محمّلة.</div>');
    els.noAnswerList.querySelectorAll('[data-no-answer-key]').forEach(btn => {
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-no-answer-key');
        const qs = visibleQuestions().filter(q => noAnswerBucket(q).key === key && !q._hasAnswer && !q._userAnswer);
        if (!qs.length) {
          alert('لا توجد أسئلة بدون إجابة مؤكدة في هذه المجموعة.');
          return;
        }
        const label = entries.find(e => e[0] === key)?.[1]?.label || '';
        hideNoAnswerPage();
        startSession('learn', qs, 0);
        els.pageTitle.textContent = `بدون إجابة مؤكدة — ${label}`;
        els.pageSubtitle.textContent = `${qs.length} سؤال للمذاكرة بدون تصحيح؛ الإجابات غير المؤكدة تظهر مع مصدرها ووسم عدم التأكيد.`;
      });
    });
  }

  // ---------- Events ----------
  function bindEvents() {
    els.continueBtn.addEventListener('click', continueWhereLeft);
    els.refreshBtn.addEventListener('click', async () => {
      els.refreshBtn.disabled = true;
      els.refreshBtn.textContent = 'جارٍ التحديث...';
      try {
        await loadQuestions();
        renderStats();
        renderTestsList();
        renderQuestionList();
        // if a session is active, try to keep it on same question id
        if (state.session && state.questions.length) {
          const currentId = state.questions[state.index]?._id;
          const byId = new Map(visibleQuestions().map(q => [q._id, q]));
          const newQs = state.session.questionIds.map(id => byId.get(id)).filter(Boolean);
          if (newQs.length) {
            state.questions = newQs;
            const newIndex = currentId ? newQs.findIndex(q => q._id === currentId) : state.index;
            state.index = newIndex >= 0 ? newIndex : Math.min(state.index, newQs.length - 1);
            renderQuestion();
          }
        }
        els.saveStatus.textContent = 'تم تحديث الأسئلة من ملفات المصدر';
      } catch (e) {
        alert('تعذر تحديث الأسئلة: ' + (e.message || e));
      } finally {
        els.refreshBtn.disabled = false;
        els.refreshBtn.textContent = 'تحديث الأسئلة';
      }
    });

    els.backupBtn.addEventListener('click', () => {
      downloadProgressBackup();
    });
    if (els.restoreInput) {
      els.restoreInput.addEventListener('change', async (e) => {
        const f = e.target.files && e.target.files[0];
        if (!f) return;
        try {
          const text = await f.text();
          const data = JSON.parse(text);
          if (!data || typeof data !== 'object') throw new Error('ملف غير صالح');
          const merged = mergeProgress(loadLocalProgress(), data);
          applyProgressToState(merged || data);
          saveLocalProgress();
          renderStats(); renderTestsList(); renderQuestionList(); renderReviewPage();
          alert('تم استيراد النسخة الاحتياطية ودمجها بنجاح.');
        } catch (err) {
          alert('تعذر استيراد الملف: ' + (err.message || err));
        } finally {
          e.target.value = '';
        }
      });
    }
    if (els.restoreBtn) {
      els.restoreBtn.addEventListener('click', () => { if (els.restoreInput) els.restoreInput.click(); });
    }

    if (els.retakeTestBtn) els.retakeTestBtn.addEventListener('click', retakeCurrentTest);
    if (els.clearTestBtn) els.clearTestBtn.addEventListener('click', clearSelectedTestAnswers);
    if (els.unhideTestBtn) els.unhideTestBtn.addEventListener('click', unhideSelectedTestAnswers);
    if (els.retakeResultBtn) els.retakeResultBtn.addEventListener('click', retakeCurrentTest);
    if (els.hideAllAnswersBtn) els.hideAllAnswersBtn.addEventListener('click', hideAllAnswersAction);
    if (els.unhideAllAnswersBtn) els.unhideAllAnswersBtn.addEventListener('click', unhideAllAnswersAction);
    if (els.clearAllAnswersBtn) els.clearAllAnswersBtn.addEventListener('click', clearAllAnswersAction);
    if (els.shuffleOptionsToggle) els.shuffleOptionsToggle.addEventListener('change', (e) => {
      state.shuffleOptions = !!e.target.checked;
      try { localStorage.setItem('qudurat_shuffle_options', state.shuffleOptions ? '1' : '0'); } catch (_) {}
      if (state.questions.length) renderQuestion();
      setSaveStatus(state.shuffleOptions ? 'خلط الخيارات مفعّل: يتغيّر ترتيب الخيارات في كل جلسة.' : 'خلط الخيارات متوقف: ترتيب الخيارات الأصلي.');
    });

    els.modeSwitch.addEventListener('click', (e) => {
      const btn = e.target.closest('.mode-btn');
      if (!btn) return;
      const mode = btn.dataset.mode;
      // determine questions to use
      let qs = state.questions.length ? state.questions : state.filteredByTest;
      if (!qs.length && state.selectedTestKey) {
        const g = getGroups().find(x => x.key === state.selectedTestKey);
        qs = g ? g.questions : [];
      }
      if (!qs.length) {
        // pick first group
        const g = getGroups()[0];
        if (g) { selectTest(g.key); return; }
        alert('لا توجد أسئلة.');
        return;
      }
      const currentId = state.questions[state.index]?._id;
      let idx = 0;
      if (currentId) {
        const found = qs.findIndex(q => q._id === currentId);
        if (found >= 0) idx = found;
      }
      startSession(mode, qs, idx);
    });

    els.prevBtn.addEventListener('click', goPrev);
    els.nextBtn.addEventListener('click', goNext);
    els.revealBtn.addEventListener('click', toggleReveal);
    if (els.speakBtn) els.speakBtn.addEventListener('click', () => speakCurrentQuestion(false));
    if (els.speakPassageBtn) els.speakPassageBtn.addEventListener('click', () => { speakPassageCurrent(); });
    if (els.autoSpeakToggle) els.autoSpeakToggle.addEventListener('change', (e) => {
      state.tts.auto = !!e.target.checked;
      localStorage.setItem('qudurat_auto_speak', state.tts.auto ? '1' : '0');
      if (state.tts.auto) speakCurrentQuestion(false); else stopSpeak();
    });
    if (els.ttsVoiceSelect) els.ttsVoiceSelect.addEventListener('change', (e) => {
      const key = normalizeTtsVoiceKey(e.target.value);
      state.tts.voiceKey = key;
      state.tts.mode = isBrowserVoiceKey(key) ? 'browser' : 'site';
      state.tts.edgeVoice = key;
      localStorage.setItem('qudurat_tts_voice', key);
      localStorage.setItem('qudurat_tts_mode', state.tts.mode);
      stopSpeak({ silent: true });
      if (state.tts.mode === 'browser') {
        selectBrowserVoice();
        populateBrowserVoiceOptions();
        setTtsStatus('وضع صوت المتصفح.');
      } else {
        setTtsStatus('جارٍ تجهيز صوت الموقع...');
        // preload / switch immediately (sessions/caches are kept per voice in engine.js)
        state.tts.engineReady = state.tts.engineReadyKey === siteVoiceId(key);
        preloadSiteTts();
        if (state.tts.auto) maybeAutoSpeak();
      }
    });
    if (els.ttsReadModeSelect) els.ttsReadModeSelect.addEventListener('change', (e) => {
      state.tts.readMode = normalizeTtsReadMode(e.target.value);
      els.ttsReadModeSelect.value = state.tts.readMode;
      localStorage.setItem('qudurat_tts_read_mode', state.tts.readMode);
      if (state.tts.auto) maybeAutoSpeak();
    });
    if (els.ttsTextStyleSelect) els.ttsTextStyleSelect.addEventListener('change', (e) => {
      state.tts.textStyle = normalizeTtsTextStyle(e.target.value);
      els.ttsTextStyleSelect.value = state.tts.textStyle;
      localStorage.setItem('qudurat_tts_text_style', state.tts.textStyle);
    });
    if (els.ttsRepeatSelect) els.ttsRepeatSelect.addEventListener('change', (e) => {
      state.tts.repeat = normalizeTtsRepeat(e.target.value);
      els.ttsRepeatSelect.value = String(state.tts.repeat);
      localStorage.setItem('qudurat_tts_repeat', String(state.tts.repeat));
    });
    if (els.ttsRateRange) els.ttsRateRange.addEventListener('input', (e) => {
      const n = Number(e.target.value);
      state.tts.playbackRate = Math.min(2.5, Math.max(0.8, n));
      if (els.ttsRateLabel) els.ttsRateLabel.textContent = state.tts.playbackRate.toFixed(2).replace(/\.00$/,'.0').replace(/0$/,'') + 'x';
      localStorage.setItem('qudurat_tts_playback_rate', String(state.tts.playbackRate));
      // apply live to current audio
      if (state.tts.audio) {
        try { state.tts.audio.playbackRate = state.tts.playbackRate; } catch {}
      }
    });
    if (els.unsureBtn) els.unsureBtn.addEventListener('click', toggleUnsureForCurrent);
    if (els.markReviewBtn) els.markReviewBtn.addEventListener('click', toggleManualReviewForCurrent);
    if (els.removeReviewBtn) els.removeReviewBtn.addEventListener('click', removeCurrentFromMistakes);
    if (els.reviewPageBtn) els.reviewPageBtn.addEventListener('click', () => { showReviewPage(); });
    if (els.noAnswerBtn) els.noAnswerBtn.addEventListener('click', showNoAnswerPage);
    if (els.noAnswerCloseBtn) els.noAnswerCloseBtn.addEventListener('click', () => { hideNoAnswerPage(); showEmpty(); });
    if (els.userAnswersExportBtn) els.userAnswersExportBtn.addEventListener('click', exportUserAnswers);
    if (els.userAnswersImportBtn && els.userAnswersInput) {
      els.userAnswersImportBtn.addEventListener('click', () => els.userAnswersInput.click());
      els.userAnswersInput.addEventListener('change', async (e) => {
        const f = e.target.files && e.target.files[0];
        if (!f) return;
        try { await importUserAnswers(f); }
        finally { e.target.value = ''; }
      });
    }
    if (els.setCorrectBtn) els.setCorrectBtn.addEventListener('click', () => {
      const q = currentQuestion();
      if (q) renderUserAnswerPicker(q);
    });
    if (els.updateBtn) els.updateBtn.addEventListener('click', refreshSiteNow);
    if (els.startReviewSessionBtn) els.startReviewSessionBtn.addEventListener('click', startMistakesSessionFromSelection);
    if (els.reviewFilterReason) els.reviewFilterReason.addEventListener('change', renderReviewPage);
    if (els.reviewFilterTest) els.reviewFilterTest.addEventListener('change', renderReviewPage);
    if (els.reviewFilterType) els.reviewFilterType.addEventListener('change', renderReviewPage);
    if (els.reviewFilterWrongCount) els.reviewFilterWrongCount.addEventListener('change', renderReviewPage);
    if (els.reviewFilterLastResult) els.reviewFilterLastResult.addEventListener('change', renderReviewPage);
    if (els.reviewOrder) els.reviewOrder.addEventListener('change', () => {});
    if (els.reviewSelectAllBtn) els.reviewSelectAllBtn.addEventListener('click', () => {
      const entries = filterMistakeEntries(getMistakeEntries());
      entries.forEach(e => { state.selectedMistakeIds[e.q._id] = true; });
      renderReviewPage();
    });
    if (els.reviewSelectNoneBtn) els.reviewSelectNoneBtn.addEventListener('click', () => {
      state.selectedMistakeIds = {};
      renderReviewPage();
    });
    if (els.reviewSelectWrongAnyBtn) els.reviewSelectWrongAnyBtn.addEventListener('click', () => {
      const entries = filterMistakeEntries(getMistakeEntries()).filter(e => e.stats.wrong > 0);
      state.selectedMistakeIds = {};
      entries.forEach(e => { state.selectedMistakeIds[e.q._id] = true; });
      renderReviewPage();
    });
    if (els.reviewSelectLastWrongBtn) els.reviewSelectLastWrongBtn.addEventListener('click', () => {
      const entries = filterMistakeEntries(getMistakeEntries()).filter(e => e.stats.last && e.stats.last.correct === false);
      state.selectedMistakeIds = {};
      entries.forEach(e => { state.selectedMistakeIds[e.q._id] = true; });
      renderReviewPage();
    });
    if (els.reviewSelectWrongGt1Btn) els.reviewSelectWrongGt1Btn.addEventListener('click', () => {
      const entries = filterMistakeEntries(getMistakeEntries()).filter(e => e.stats.wrong > 1);
      state.selectedMistakeIds = {};
      entries.forEach(e => { state.selectedMistakeIds[e.q._id] = true; });
      renderReviewPage();
    });
    els.endSessionBtn.addEventListener('click', endSession);
    els.reviewWrongBtn.addEventListener('click', reviewWrong);
    els.backHomeBtn.addEventListener('click', showEmpty);

    document.addEventListener('keydown', (e) => {
      const tag = (document.activeElement && document.activeElement.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || document.activeElement?.isContentEditable) return;
      if (els.questionView.classList.contains('hidden')) return;

      if (e.key >= '1' && e.key <= '5') {
        const idx = Number(e.key) - 1;
        const q = currentQuestion();
        const opts = q ? displayOptions(q) : [];
        if (q && opts[idx]) {
          e.preventDefault();
          onChoose(opts[idx].label);
        }
      } else if (e.key === 'Enter' && e.shiftKey) {
        e.preventDefault();
        goPrev();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        goNext();
      } else if (e.key === 'ArrowLeft') {
        // RTL: ArrowLeft feels like "next" to some users, ArrowRight "prev"
        e.preventDefault();
        goNext();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goPrev();
      } else if (e.key === 'u' || e.key === 'U' || e.key === 'ع') {
        e.preventDefault();
        toggleUnsureForCurrent();
      } else if (e.key === 'r' || e.key === 'R' || e.key === 'ق') {
        e.preventDefault();
        toggleManualReviewForCurrent();
      } else if (e.key === 's' || e.key === 'S' || e.key === 'س') {
        e.preventDefault();
        toggleSpeakCurrent();
      }
    });
  }

  // ---------- Init ----------
  async function refreshQuestionsSilently() {
    try {
      const before = state.allQuestions.length;
      await loadQuestions();
      if (state.allQuestions.length !== before) {
        renderStats(); renderTestsList(); renderQuestionList();
        if (state.session && state.questions.length) {
          const currentId = state.questions[state.index]?._id;
          const byId = new Map(visibleQuestions().map(q => [q._id, q]));
          const newQs = state.session.questionIds.map(id => byId.get(id)).filter(Boolean);
          if (newQs.length) { state.questions = newQs; const ni = currentId ? newQs.findIndex(q=>q._id===currentId) : state.index; state.index = ni>=0?ni:Math.min(state.index,newQs.length-1); renderQuestion(); }
        }
        els.saveStatus.textContent = 'تم اكتشاف أسئلة جديدة وتحديثها';
      }
    } catch (_) {}
  }

  async function init() {
    try { state.shuffleOptions = localStorage.getItem('qudurat_shuffle_options') === '1'; } catch (_) { state.shuffleOptions = false; }
    if (els.shuffleOptionsToggle) els.shuffleOptionsToggle.checked = state.shuffleOptions;
    bindEvents();
    initTTS();
    try { await loadSectionMap(); } catch (e) { console.warn('section map load failed', e); }
    try {
      await loadQuestions();
    } catch (e) {
      els.testsList.innerHTML = `<div class="muted small">خطأ في تحميل الأسئلة: ${esc(e.message || e)}</div>`;
      els.emptyState.innerHTML = `
        <div class="empty-icon">⚠️</div>
        <h3>تعذر تحميل الأسئلة</h3>
        <p class="muted">تأكد من وجود الملف <code>data/questions.json</code> وأنه بصيغة JSON صحيحة.</p>
        <p class="muted small">${esc(e.message || e)}</p>`;
      return;
    }
    loadUserAnswers();
    applySectionOverlay();

    const local = loadLocalProgress();
    const server = await loadServerProgress();
    const merged = mergeProgress(local, server);
    if (merged) {
      if (merged.answers) state.answers = merged.answers;
      state.hiddenAnswers = new Set(Array.isArray(merged.hidden_answers) ? merged.hidden_answers : []);
      if (merged.reviews) state.reviews = merged.reviews;
      if (merged.mistakes) state.mistakes = merged.mistakes;
      if (merged.attemptsByQid) state.attemptsByQid = merged.attemptsByQid;
      if (merged.tts) {
        if (merged.tts.rate) state.tts.rate = merged.tts.rate;
        if (typeof merged.tts.playbackRate === 'number') state.tts.playbackRate = merged.tts.playbackRate;
        if (typeof merged.tts.auto === 'boolean') state.tts.auto = merged.tts.auto;
        const savedRate = Number(localStorage.getItem('qudurat_tts_playback_rate'));
        if (Number.isFinite(savedRate) && savedRate >= 0.8 && savedRate <= 2.5) state.tts.playbackRate = savedRate;
        const savedKey = localStorage.getItem('qudurat_tts_voice');
        const mergedKey = normalizeTtsVoiceKey(merged.tts.voice || merged.tts.mode || 'site');
        const key = savedKey ? normalizeTtsVoiceKey(savedKey) : mergedKey;
        state.tts.voiceKey = key;
        state.tts.mode = isBrowserVoiceKey(key) ? 'browser' : 'site';
        state.tts.edgeVoice = key;
        if (els.autoSpeakToggle) els.autoSpeakToggle.checked = state.tts.auto;
        if (els.ttsVoiceSelect) els.ttsVoiceSelect.value = state.tts.voiceKey;
        if (els.ttsRateRange) els.ttsRateRange.value = String(state.tts.playbackRate);
        if (els.ttsRateLabel) els.ttsRateLabel.textContent = (Number(state.tts.playbackRate).toFixed(2).replace(/\.00$/,'.0').replace(/0$/,'')) + 'x';
      }
      // also persist merged locally
      localStorage.setItem('qudurat_progress_v1', JSON.stringify(buildProgressPayload()));
    }

    renderStats();
    renderTestsList();
    renderQuestionList();

    // auto-select first group for convenience (but don't force-start a session)
    const groups = getGroups();
    if (groups.length) {
      state.selectedTestKey = groups[0].key;
      state.filteredByTest = groups[0].questions;
      els.pageTitle.textContent = 'الصفحة الرئيسية';
      els.pageSubtitle.textContent = `محمّل ${visibleQuestions().length} سؤال للمراجعة. اختر اختبارًا أو اضغط "كمّل من حيث وقفت".`;
      renderTestsList();
      renderQuestionList();
    } else {
      els.pageSubtitle.textContent = 'لا توجد أسئلة بعد. أضف أسئلة إلى data/questions.json ثم اضغط "تحديث الأسئلة".';
    }

    // Auto-refresh so newly added questions appear without manual reload (online only).
    setInterval(() => { if (navigator.onLine) refreshQuestionsSilently(); }, 15000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden && navigator.onLine) refreshQuestionsSilently(); });
    registerServiceWorker();
    preloadSiteTtsWhenCached();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
