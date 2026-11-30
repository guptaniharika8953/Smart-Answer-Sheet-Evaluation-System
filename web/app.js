(function () {
  var PASS_PERCENT = 40;
  var MODEL = "claude-sonnet-5-5";
  var sample = false, downloads = true;
  var imageLimits = { mediaTypes: ["image/jpeg", "image/png", "image/webp", "image/gif"], maxInputBytes: 25 * 1024 * 1024 };
  var ctl = null, running = false;
  var nextId = 1;

  var key = [
    { q: "1", answer: "Photosynthesis. Plants make glucose from carbon dioxide and water using sunlight, releasing oxygen.", marks: 3 },
    { q: "2", answer: "Mitochondria, the powerhouse of the cell, where cellular respiration releases energy.", marks: 2 },
    { q: "3", answer: "Evaporation, condensation, precipitation, collection (the water cycle).", marks: 4 }
  ];
  var sheets = [];

  function $(id) { return document.getElementById(id); }
  function h(tag, attrs) {
    var el = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === "class") el.className = attrs[k];
      else if (k === "text") el.textContent = attrs[k];
      else if (k.slice(0, 2) === "on") el.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] === true) el.setAttribute(k, "");
      else if (attrs[k] !== false && attrs[k] != null) el.setAttribute(k, attrs[k]);
    });
    for (var i = 2; i < arguments.length; i++) {
      var c = arguments[i];
      if (c == null) continue;
      el.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    }
    return el;
  }
  function num(v, d) { var n = parseFloat(v); return isFinite(n) ? n : d; }
  function half(n) { return Math.round(n * 2) / 2; }
  function fmt(n) { return Number.isInteger(n) ? String(n) : n.toFixed(1); }
  function keyTotal() { return key.reduce(function (s, k) { return s + (k.marks || 0); }, 0); }
  function sheetTotal(s) { return (s.answers || []).reduce(function (t, a) { return t + (a.marks || 0); }, 0); }
  function gradeFor(p) { return p >= 90 ? "A+" : p >= 80 ? "A" : p >= 70 ? "B" : p >= 60 ? "C" : p >= 50 ? "D" : p >= PASS_PERCENT ? "E" : "F"; }

  /* ---------- Answer key ---------- */
  function renderKey() {
    var list = $("keyList");
    list.textContent = "";
    if (!key.length) list.appendChild(h("div", { class: "empty", text: "No questions yet. Add the first question and its expected answer." }));
    key.forEach(function (k, i) {
      var qIn = h("input", { type: "text", id: "kq" + i, value: k.q, "aria-label": "Question number", onchange: function (e) { k.q = e.target.value.trim(); } });
      var aIn = h("textarea", { id: "ka" + i, rows: "2", "aria-label": "Expected answer or key points", onchange: function (e) { k.answer = e.target.value; } });
      aIn.value = k.answer;
      var mIn = h("input", { type: "number", id: "km" + i, min: "0", step: "0.5", value: String(k.marks), "aria-label": "Marks", onchange: function (e) { k.marks = Math.max(0, num(e.target.value, 0)); e.target.value = k.marks; updateKeyTotal(); } });
      list.appendChild(h("div", { class: "key-row" },
        h("div", { class: "field" }, h("label", { class: "label", for: "kq" + i, text: "Q." }), qIn),
        h("div", { class: "field answer" }, h("label", { class: "label", for: "ka" + i, text: "Expected answer / key points" }), aIn),
        h("div", { class: "field" }, h("label", { class: "label", for: "km" + i, text: "Marks" }), mIn),
        h("button", { class: "icon-btn", type: "button", "aria-label": "Remove question " + k.q, text: "×", onclick: function () { key.splice(i, 1); renderKey(); } })
      ));
    });
    updateKeyTotal();
  }
  function updateKeyTotal() { $("keyTotal").textContent = fmt(keyTotal()); updateRunState(); }

  $("addQ").addEventListener("click", function () {
    var n = key.length ? (parseInt(key[key.length - 1].q, 10) || key.length) + 1 : 1;
    key.push({ q: String(n), answer: "", marks: 1 });
    renderKey();
    var rows = $("keyList").querySelectorAll("textarea");
    if (rows.length) rows[rows.length - 1].focus();
  });
  $("clearKey").addEventListener("click", function () { key = []; renderKey(); });

  /* ---------- Upload ---------- */
  var drop = $("drop"), fileInput = $("fileInput");
  ["dragenter", "dragover"].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add("over"); }); });
  ["dragleave", "drop"].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove("over"); }); });
  drop.addEventListener("drop", function (e) { addFiles(e.dataTransfer && e.dataTransfer.files); });
  drop.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fileInput.click(); } });
  fileInput.addEventListener("change", function () { addFiles(fileInput.files); fileInput.value = ""; });

  function addFiles(files) {
    if (!files) return;
    var okTypes = imageLimits && imageLimits.mediaTypes ? imageLimits.mediaTypes : ["image/jpeg", "image/png", "image/webp", "image/gif"];
    var skipped = 0;
    Array.prototype.forEach.call(files, function (f) {
      if (okTypes.indexOf(f.type) === -1 || (imageLimits && f.size > imageLimits.maxInputBytes)) { skipped++; return; }
      sheets.push({ id: nextId++, file: f, url: URL.createObjectURL(f), name: "", roll: "", status: "ready", answers: [], remark: "", open: false, err: "" });
    });
    if (skipped) setBanner(skipped + " file" + (skipped > 1 ? "s were" : " was") + " skipped. Use JPG, PNG or WebP images under the size limit.", true);
    renderSheets();
  }

  /* ---------- Evaluation ---------- */
  function buildPrompt() {
    var keyJson = JSON.stringify(key.map(function (k) { return { q: k.q, expected: k.answer, max_marks: k.marks }; }));
    return [
      "You are marking a student's handwritten answer sheet shown in the attached image.",
      "Answer key (JSON): " + keyJson,
      "Rules:",
      "- Read the student's answer for each question in the key, matching by question number.",
      "- Award marks from 0 up to max_marks in steps of 0.5. Give partial credit for partly correct answers and accept correct answers in different words.",
      "- If an answer is missing, award 0 and say so. If it cannot be read, award 0 and say it was illegible.",
      "- Do not invent text the student did not write.",
      "- Keep each feedback to one short sentence.",
      "- Read the student's name and roll number from the sheet if present, otherwise use an empty string.",
      'Reply with only JSON: {"student_name": string, "roll_no": string, "answers": [{"q": string, "student_answer": string, "marks": number, "feedback": string}], "remark": string}'
    ].join("\n");
  }

  function applyResult(s, out) {
    var got = Array.isArray(out && out.answers) ? out.answers : [];
    s.name = s.name || String((out && out.student_name) || "").slice(0, 80);
    s.roll = s.roll || String((out && out.roll_no) || "").slice(0, 40);
    s.remark = String((out && out.remark) || "").slice(0, 400);
    s.answers = key.map(function (k, i) {
      var a = got.filter(function (x) { return String(x && x.q).trim() === String(k.q).trim(); })[0] || got[i] || {};
      var m = Math.min(k.marks, Math.max(0, half(num(a.marks, 0))));
      return { q: k.q, max: k.marks, read: String(a.student_answer || "").slice(0, 600), marks: m, feedback: String(a.feedback || "").slice(0, 300) };
    });
  }

  // Shrink the photo to at most 1600px and re-encode as JPEG so the upload stays small.
  async function shrink(file) {
    var bmp = await createImageBitmap(file);
    var scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    var canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    var ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    var blob = await new Promise(function (res) { canvas.toBlob(res, "image/jpeg", 0.85); });
    var dataUrl = await new Promise(function (res, rej) {
      var r = new FileReader();
      r.onload = function () { res(r.result); };
      r.onerror = rej;
      r.readAsDataURL(blob);
    });
    return { mediaType: "image/jpeg", data: String(dataUrl).split(",")[1] };
  }

  // Sends one sheet to the Java server, which forwards it to the Claude API.
  async function evaluateSheet(s, prompt, signal) {
    var img;
    try { img = await shrink(s.file); } catch (e) { throw { code: "image_rejected" }; }
    var body = {
      model: MODEL,
      max_tokens: 4000,
      messages: [{
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: img.mediaType, data: img.data } },
          { type: "text", text: prompt }
        ]
      }]
    };
    var res = await fetch("/api/evaluate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: signal
    });
    var txt = await res.text();
    if (!res.ok) {
      throw { code: res.status === 429 ? "rate_limited" : (res.status === 401 || res.status === 403) ? "no_key" : "upstream_error", message: txt };
    }
    var data = JSON.parse(txt);
    var text = (data.content || []).filter(function (b) { return b.type === "text"; }).map(function (b) { return b.text; }).join("");
    var m = text.match(/\{[\s\S]*\}/);
    if (!m) throw { code: "invalid_json" };
    try { return JSON.parse(m[0]); } catch (e) { throw { code: "invalid_json" }; }
  }

  function errCopy(e) {
    var c = e && e.code;
    if (c === "no_key") return "The API key was rejected. Check ANTHROPIC_API_KEY or api-key.txt, then restart the server.";
    if (c === "rate_limited") return "Too many requests right now. Wait a minute, then evaluate again.";
    if (c === "image_rejected" || c === "images_unavailable") return "This image could not be read. Try a clearer JPG or PNG.";
    if (c === "invalid_json") return "The reply could not be understood. Try this sheet again.";
    if (c === "refused") return "This sheet could not be evaluated.";
    return "Something went wrong. Try this sheet again.";
  }

  async function runAll() {
    if (running || !sample) return;
    var todo = sheets.filter(function (s) { return s.status !== "done"; });
    if (!todo.length || !key.length) return;
    running = true; ctl = new AbortController();
    var done = 0, total = todo.length, prompt = buildPrompt();
    setRunUi(true, done, total);
    for (var i = 0; i < todo.length; i++) {
      var s = todo[i];
      if (ctl.signal.aborted) break;
      s.status = "working"; s.err = ""; renderSheets();
      try {
        var out = await evaluateSheet(s, prompt, ctl.signal);
        applyResult(s, out); s.status = "done";
      } catch (e) {
        if (e && (e.name === "AbortError" || e.code === "cancelled")) { s.status = "ready"; break; }
        s.status = "error"; s.err = errCopy(e);
        if (e && (e.code === "rate_limited" || e.code === "no_key")) { renderSheets(); break; }
      }
      done++; setRunUi(true, done, total); renderSheets();
    }
    sheets.forEach(function (x) { if (x.status === "working") x.status = "ready"; });
    running = false; ctl = null;
    setRunUi(false, done, total); renderSheets();
  }

  function setRunUi(on, done, total) {
    $("stopBtn").hidden = !on;
    $("progressWrap").hidden = !on;
    $("progressBar").style.width = total ? Math.round(done / total * 100) + "%" : "0";
    $("runNote").textContent = on ? "Evaluating " + Math.min(done + 1, total) + " of " + total + ". Each sheet takes about half a minute." : "";
    updateRunState();
  }
  function updateRunState() {
    var pending = sheets.some(function (s) { return s.status !== "done"; });
    $("runBtn").disabled = running || !sample || !imageLimits || !pending || !key.length || keyTotal() <= 0;
    $("runBtn").textContent = sheets.some(function (s) { return s.status === "done"; }) && pending ? "Evaluate remaining sheets" : "Evaluate sheets";
  }
  $("runBtn").addEventListener("click", runAll);
  $("stopBtn").addEventListener("click", function () { if (ctl) ctl.abort(); });

  /* ---------- Results ---------- */
  function renderStats() {
    var done = sheets.filter(function (s) { return s.status === "done"; });
    var box = $("stats"); box.textContent = "";
    var kt = keyTotal();
    var pcts = done.map(function (s) { return kt ? sheetTotal(s) / kt * 100 : 0; });
    function stat(v, l) { box.appendChild(h("div", { class: "stat" }, h("b", { text: v }), h("span", { text: l }))); }
    stat(done.length + "/" + sheets.length, "Sheets evaluated");
    if (done.length) {
      stat(Math.round(pcts.reduce(function (a, b) { return a + b; }, 0) / pcts.length) + "%", "Class average");
      stat(Math.round(Math.max.apply(null, pcts)) + "%", "Highest");
      stat(Math.round(Math.min.apply(null, pcts)) + "%", "Lowest");
      stat(Math.round(pcts.filter(function (p) { return p >= PASS_PERCENT; }).length / pcts.length * 100) + "%", "Passed (" + PASS_PERCENT + "%+)");
    }
    $("exportBtn").disabled = !done.length || !downloads;
  }

  function statusPill(s) {
    if (s.status === "working") return h("span", { class: "pill warn", text: "Reading…" });
    if (s.status === "error") return h("span", { class: "pill bad", text: "Failed" });
    if (s.status === "done") {
      var kt = keyTotal(), p = kt ? sheetTotal(s) / kt * 100 : 0;
      return h("span", { class: "pill " + (p >= PASS_PERCENT ? "good" : "bad"), text: "Grade " + gradeFor(p) });
    }
    return h("span", { class: "pill", text: "Not evaluated" });
  }

  function renderSheets() {
    var box = $("sheets"); box.textContent = "";
    if (!sheets.length) {
      box.appendChild(h("div", { class: "empty", text: "Uploaded sheets and their marks will appear here." }));
    }
    sheets.forEach(function (s, idx) {
      var kt = keyTotal(), tot = sheetTotal(s);
      var head = h("button", { class: "sheet-head", type: "button", "aria-expanded": s.open ? "true" : "false", onclick: function () { s.open = !s.open; renderSheets(); } },
        h("img", { class: "thumb", src: s.url, alt: "Answer sheet " + (idx + 1) }),
        h("span", { class: "who" },
          h("b", { text: s.name || "Sheet " + (idx + 1) }),
          h("small", { text: s.roll ? "Roll " + s.roll : s.file.name })
        ),
        s.status === "done"
          ? h("span", { class: "score" }, h("b", { text: fmt(tot) + " / " + fmt(kt) }), h("small", { text: (kt ? Math.round(tot / kt * 100) : 0) + "%" }))
          : h("span"),
        statusPill(s)
      );
      var card = h("div", { class: "sheet" }, head);
      if (s.open) card.appendChild(sheetBody(s, idx));
      box.appendChild(card);
    });
    renderStats(); updateRunState();
  }

  function sheetBody(s, idx) {
    var body = h("div", { class: "sheet-body" });
    body.appendChild(h("img", { class: "full", src: s.url, alt: "Answer sheet " + (idx + 1) + " full size" }));
    var right = h("div");
    right.appendChild(h("div", { class: "meta-row" },
      h("div", {}, h("label", { class: "label", for: "sn" + s.id, text: "Student name" }), h("input", { type: "text", id: "sn" + s.id, value: s.name, onchange: function (e) { s.name = e.target.value.trim(); renderSheets(); } })),
      h("div", {}, h("label", { class: "label", for: "sr" + s.id, text: "Roll number" }), h("input", { type: "text", id: "sr" + s.id, value: s.roll, onchange: function (e) { s.roll = e.target.value.trim(); renderSheets(); } }))
    ));
    if (s.err) right.appendChild(h("div", { class: "notice bad", text: s.err }));
    if (s.status === "done") {
      var tbody = h("tbody");
      s.answers.forEach(function (a, i) {
        tbody.appendChild(h("tr", {},
          h("td", { class: "q", text: "Q" + a.q }),
          h("td", { text: a.read || "—" }),
          h("td", {}, h("input", { type: "number", min: "0", max: String(a.max), step: "0.5", value: String(a.marks), "aria-label": "Marks for question " + a.q,
            onchange: function (e) { a.marks = Math.min(a.max, Math.max(0, half(num(e.target.value, 0)))); renderSheets(); } }), " / " + fmt(a.max)),
          h("td", { class: "fb", text: a.feedback })
        ));
      });
      right.appendChild(h("div", { class: "table-scroll" }, h("table", {},
        h("thead", {}, h("tr", {}, h("th", { text: "Q" }), h("th", { text: "Student wrote" }), h("th", { text: "Marks" }), h("th", { text: "Feedback" }))),
        tbody)));
      if (s.remark) right.appendChild(h("p", { class: "remark", text: s.remark }));
    } else if (s.status === "ready") {
      right.appendChild(h("p", { class: "sub", text: "Not evaluated yet. Press Evaluate sheets above." }));
    }
    var actions = h("div", { class: "sheet-actions" });
    if (s.status === "done" || s.status === "error") {
      actions.appendChild(h("button", { class: "btn-quiet", type: "button", text: "Evaluate again", disabled: running || !sample, onclick: function () { s.status = "ready"; s.answers = []; renderSheets(); runAll(); } }));
    }
    actions.appendChild(h("button", { class: "btn-quiet", type: "button", text: "Remove sheet", disabled: running, onclick: function () { URL.revokeObjectURL(s.url); sheets.splice(idx, 1); renderSheets(); } }));
    right.appendChild(actions);
    body.appendChild(right);
    return body;
  }

  /* ---------- Export ---------- */
  function csvCell(v) {
    var t = String(v == null ? "" : v);
    if (/^[=+\-@\t\r]/.test(t)) t = "'" + t;
    return '"' + t.replace(/"/g, '""') + '"';
  }
  $("exportBtn").addEventListener("click", async function () {
    if (!downloads) return;
    var done = sheets.filter(function (s) { return s.status === "done"; });
    var kt = keyTotal();
    var head = ["Student", "Roll no"].concat(key.map(function (k) { return "Q" + k.q + " (/" + fmt(k.marks) + ")"; }), ["Total", "Out of", "Percent", "Grade"]);
    var rows = [head].concat(done.map(function (s, i) {
      var p = kt ? sheetTotal(s) / kt * 100 : 0;
      return [s.name || "Sheet " + (sheets.indexOf(s) + 1), s.roll].concat(s.answers.map(function (a) { return a.marks; }), [sheetTotal(s), kt, Math.round(p * 10) / 10, gradeFor(p)]);
    }));
    var csv = rows.map(function (r) { return r.map(csvCell).join(","); }).join("\r\n");
    var name = ($("examTitle").value || "results").replace(/[^\w\-]+/g, "-").replace(/^-+|-+$/g, "") || "results";
    try {
      var url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
      var a = document.createElement("a");
      a.href = url; a.download = name + ".csv";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
    } catch (e) { setBanner("The file was not saved. Press Export CSV to try again.", true); }
  });

  /* ---------- Banner + startup ---------- */
  function setBanner(msg, bad) {
    var b = $("banner"); b.textContent = "";
    if (msg) b.appendChild(h("div", { class: "notice" + (bad ? " bad" : ""), role: "status", text: msg }));
  }

  renderKey(); renderSheets();

  // Ask the Java server whether an API key is configured.
  fetch("/api/status").then(function (r) { return r.json(); }).then(function (st) {
    sample = !!st.keyConfigured;
    if (!sample) setBanner("No API key found. Set ANTHROPIC_API_KEY or put the key in api-key.txt, then restart the server. See README.md.", true);
    updateRunState(); renderStats();
  }).catch(function () {
    setBanner("Cannot reach the Java server. Make sure it is running (see README.md).", true);
  });
})();
