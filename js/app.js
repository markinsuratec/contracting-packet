// UniTrust Contracting Packet - all state lives in this in-memory object.
// Nothing is written to localStorage, cookies, IndexedDB or the network.
(function () {
  "use strict";

  // ---- Editable text ------------------------------------------------------------
  const SUBMIT_HELP =
    "Send your finished PDF to your UniTrust contracting contact. Questions? Email contracting@insuratec.org.";

  // ---- State ---------------------------------------------------------------------
  const S = {
    f: {}, bg: {}, addrRows: [{}], carriers: [{}], files: {}, agree: {}, bypass: {},
    biz: false, mailDiff: false, noCarriers: false, sigData: null, resign: false,
    log: [], done: {}, sigType: "", startedAt: new Date().toISOString(),
  };
  // Activity log kept in memory only; it records WHAT happened and WHEN, never field contents.
  const logEv = (m) => S.log.push({ t: new Date().toISOString(), m });
  let step = 0, maxStep = 0, result = null, busy = "";
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const digits = (s) => String(s || "").replace(/\D/g, "");
  const fmt = (v) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || ""); return m ? `${m[2]}/${m[3]}/${m[1]}` : v || ""; };

  function getPath(p) { return p.split(".").reduce((o, k) => (o == null ? o : o[k]), S); }
  function setPath(p, v) {
    const ks = p.split("."); let o = S;
    for (let i = 0; i < ks.length - 1; i++) {
      if (o[ks[i]] == null) o[ks[i]] = /^\d+$/.test(ks[i + 1]) ? [] : {};
      o = o[ks[i]];
    }
    o[ks[ks.length - 1]] = v;
  }

  // ---- Input masks ------------------------------------------------------------------
  const MASKS = {
    ssn: (v) => { const d = digits(v).slice(0, 9); return d.replace(/^(\d{3})(\d{1,2})?(\d{1,4})?$/, (m, a, b, c) => a + (b ? "-" + b : "") + (c ? "-" + c : "")); },
    ein: (v) => { const d = digits(v).slice(0, 9); return d.length > 2 ? d.slice(0, 2) + "-" + d.slice(2) : d; },
    phone: (v) => { const d = digits(v).slice(0, 10); if (d.length > 6) return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`; if (d.length > 3) return `(${d.slice(0, 3)}) ${d.slice(3)}`; return d.length ? "(" + d : ""; },
    zip: (v) => { const d = digits(v).slice(0, 9); return d.length > 5 ? d.slice(0, 5) + "-" + d.slice(5) : d; },
    digits: (v) => digits(v).slice(0, 17),
    routing: (v) => digits(v).slice(0, 9),
    caps2: (v) => String(v).toUpperCase().slice(0, 2),
  };

  // ---- Field builders ----------------------------------------------------------------
  function field(label, path, o = {}) {
    const v = getPath(path), id = "f_" + path.replace(/\W/g, "_");
    const cls = `fld s${o.span || 6}`;
    const star = o.req ? ' <b class="req" aria-hidden="true">*</b>' : "";
    const common = `id="${id}" data-k="${path}"${o.mask ? ` data-mask="${o.mask}"` : ""}${o.re ? ' data-re="1"' : ""}`
      + ` autocomplete="${o.ac || "off"}"${o.req ? ' aria-required="true"' : ""}`;
    let ctl;
    if (o.opts) {
      ctl = `<select ${common}><option value="">Select…</option>${o.opts.map((x) => `<option${v === x ? " selected" : ""}>${esc(x)}</option>`).join("")}</select>`;
    } else if (o.area) {
      ctl = `<textarea ${common} rows="${o.rows || 4}" placeholder="${esc(o.ph || "")}">${esc(v)}</textarea>`;
    } else {
      const type = o.type || "text";
      ctl = `<input type="${type}" ${common} value="${esc(v)}" placeholder="${esc(o.ph || "")}"${o.inputmode ? ` inputmode="${o.inputmode}"` : ""}${o.max ? ` maxlength="${o.max}"` : ""}${o.ro ? " readonly" : ""}>`;
    }
    return `<label class="${cls}" for="${id}"><span>${esc(label)}${star}</span>${ctl}${o.hint ? `<small class="hint">${o.hint}</small>` : ""}</label>`;
  }
  const states = (label, path, o = {}) => field(label, path, Object.assign({ span: 3, opts: US_STATES }, o));
  function radios(path, options, o = {}) {
    const v = getPath(path);
    return `<div class="opts" role="radiogroup">${options.map(([val, text]) =>
      `<label><input type="radio" name="${path}" data-k="${path}" value="${esc(val)}"${v === val ? " checked" : ""}${o.re ? ' data-re="1"' : ""}> <span>${text}</span></label>`).join("")}</div>`;
  }
  function check(path, text, o = {}) {
    return `<label class="check"><input type="checkbox" data-k="${path}" data-bool="1"${getPath(path) ? " checked" : ""}${o.re ? ' data-re="1"' : ""}> <span>${text}</span></label>`;
  }
  const hasData = () => Object.keys(S.f).some((k) => S.f[k]);

  // ---- Files -------------------------------------------------------------------------
  const ACCEPT = ".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg";
  const MAX_FILE = 25 * 1024 * 1024;
  function fileOk(file) {
    if (!/\.(pdf|png|jpe?g)$/i.test(file.name)) return "Only PDF, PNG or JPG files can be attached (iPhone HEIC photos: re-save as JPG first).";
    if (file.size > MAX_FILE) return "That file is larger than 25 MB.";
    return "";
  }
  async function readFile(file) {
    const type = /pdf$/i.test(file.name) ? "application/pdf" : /png$/i.test(file.name) ? "image/png" : "image/jpeg";
    return { name: file.name, type, size: file.size, bytes: new Uint8Array(await file.arrayBuffer()) };
  }
  const who = () => `${(S.f.first || "First").trim()} ${(S.f.last || "Last").trim()}`;
  const fileNames = () => Object.assign({
    aml: `${who()} AML.pdf`, eo: `${who()} E&O.pdf`,
    dl: `${who()} DL.pdf`, check: `${who()} Voided Check.pdf`,
  }, ...LIC.keys(S).map((k) => ({ [k]: LIC.name(S, who(), k) })));
  function fileSlot(key, title, hint) {
    const f = S.files[key];
    return `<div class="file"><div><strong>${title}</strong><div class="filehint">${hint}</div></div>
      ${f ? `<div class="fileitem"><span><span class="ok">✓ Attached:</span> <span class="nm">${esc(f.name)}</span> <small>(${Math.round(f.size / 1024)} KB)</small><br><small class="hint">It will be included in your packet as “${esc(fileNames()[key])}”.</small></span>
        <button type="button" class="btn sm" data-act="rmfile" data-key="${key}">Remove</button></div>`
        : `<div class="row"><input type="file" accept="${ACCEPT}" data-file="${key}" aria-label="${esc(title)}"><span class="dropmsg">or drag and drop the file here</span></div>`}
      <div class="hint err-${key}"></div></div>`;
  }
  function bgFiles(id) {
    const list = (S.bg[id] && S.bg[id].files) || [];
    return `<div class="file"><strong>Supporting documents (optional)</strong>
      <small class="hint"><br>Court papers, letters, etc. They are placed right after the explanation in your packet.</small>
      ${list.map((f, i) => `<div class="fileitem"><span class="nm">${esc(f.name)}</span><button type="button" class="btn sm" data-act="rmbg" data-id="${id}" data-i="${i}">Remove</button></div>`).join("")}
      <div class="row"><input type="file" accept="${ACCEPT}" multiple data-bgfile="${id}" aria-label="Supporting documents for question ${id}"><span class="dropmsg">or drag and drop files here</span></div>
      <div class="hint err-bg-${id}"></div></div>`;
  }

  // ---- Signature -----------------------------------------------------------------------
  function sigBlock() {
    if (S.sigData && !S.resign) {
      return `<div><strong>Your signature</strong><div><div class="sigprev"><img alt="Your signature" src="${S.sigData}"></div></div>
        <div class="sigrow"><button type="button" class="btn sm" data-act="resign">Redraw signature</button></div></div>`;
    }
    return `<div><strong>Sign here</strong> <small class="hint">(draw with your finger, mouse or trackpad — or use a typed signature)</small>
      <canvas id="sigpad" class="sigpad" width="900" height="255" aria-label="Signature pad"></canvas>
      <div class="sigrow">
        <button type="button" class="btn sm" data-act="sigclear">Clear</button>
        <button type="button" class="btn sm" data-act="sigtype">Use typed signature</button>
        <button type="button" class="btn sm primary" data-act="sigsave">Save signature</button>
      </div><div class="hint err-sig"></div></div>`;
  }
  function initPad() {
    const c = $("#sigpad"); if (!c) return;
    const ctx = c.getContext("2d");
    ctx.lineWidth = 4; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = "#000";
    let drawing = false, ink = false, last = null;
    const pos = (e) => { const r = c.getBoundingClientRect(); return { x: (e.clientX - r.left) * (c.width / r.width), y: (e.clientY - r.top) * (c.height / r.height) }; };
    c.addEventListener("pointerdown", (e) => { drawing = true; last = pos(e); c.setPointerCapture(e.pointerId); ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(last.x + 0.1, last.y + 0.1); ctx.stroke(); ink = true; c._ink = true; c._type = "drawn"; e.preventDefault(); });
    c.addEventListener("pointermove", (e) => { if (!drawing) return; const p = pos(e); ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(p.x, p.y); ctx.stroke(); last = p; e.preventDefault(); });
    const end = () => { drawing = false; };
    c.addEventListener("pointerup", end); c.addEventListener("pointercancel", end);
    c._ctx = ctx;
  }
  function trimCanvas(c) {
    const w = c.width, h = c.height, data = c.getContext("2d").getImageData(0, 0, w, h).data;
    let x0 = w, y0 = h, x1 = 0, y1 = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (data[(y * w + x) * 4 + 3] > 10) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 <= x0 || y1 <= y0) return null;
    const pad = 8, o = document.createElement("canvas");
    o.width = x1 - x0 + pad * 2; o.height = y1 - y0 + pad * 2;
    o.getContext("2d").drawImage(c, x0 - pad, y0 - pad, o.width, o.height, 0, 0, o.width, o.height);
    return o.toDataURL("image/png");
  }
  function sigAction(act) {
    const c = $("#sigpad"); if (!c) return;
    const ctx = c._ctx;
    if (act === "sigclear") { ctx.clearRect(0, 0, c.width, c.height); c._ink = false; c._type = ""; }
    if (act === "sigtype") {
      const name = (S.f.legalName || who()).trim();
      ctx.clearRect(0, 0, c.width, c.height);
      let size = 120; ctx.fillStyle = "#000";
      do { ctx.font = `italic ${size}px "Snell Roundhand","Segoe Script","Brush Script MT","Apple Chancery",cursive`; size -= 6; } while (ctx.measureText(name).width > c.width - 60 && size > 30);
      ctx.textBaseline = "middle"; ctx.fillText(name, 30, c.height / 2); c._ink = true; c._type = "typed";
    }
    if (act === "sigsave") {
      const url = c._ink ? trimCanvas(c) : null;
      if (!url) { $(".err-sig").textContent = "Please draw or type your signature first."; return; }
      S.sigData = url; S.sigType = c._type || "drawn"; S.resign = false; logEv(`Signature saved (${S.sigType})`); render();
    }
  }

  // ---- Signing block shared by several steps -------------------------------------------------
  function signBlock(agreeKey, dateKey, text) {
    return `<h2>Signature</h2>${sigBlock()}
      <div class="grid signgrid"><div class="s12">${check("agree." + agreeKey, text)}</div>
      ${field("Date", "f." + dateKey, { type: "date", span: 4, req: true })}</div>`;
  }

  // ---- Validation -------------------------------------------------------------------------------
  const empty = (p) => { const v = getPath(p); return v == null || String(v).trim() === ""; };
  const need = (paths) => paths.filter(empty);
  const abaOk = (r) => { if (!/^\d{9}$/.test(r)) return false; const d = r.split("").map(Number); return (3 * (d[0] + d[3] + d[6]) + 7 * (d[1] + d[4] + d[7]) + (d[2] + d[5] + d[8])) % 10 === 0; };
  function sevenYearsAgo() { const d = new Date(); d.setFullYear(d.getFullYear() - 7); return d.toISOString().slice(0, 10); }

  function coverage() {
    syncAddr();
    const dates = S.addrRows.map((r) => r.moveIn).filter(Boolean).sort();
    const need7 = sevenYearsAgo();
    return { earliest: dates[0], ok: !!dates[0] && dates[0] <= need7, need7 };
  }
  function syncAddr() {
    const F = S.f;
    S.addrRows[0] = { street: F.addr, city: F.city, state: F.state, zip: F.zip, moveIn: F.moveIn, moveOut: "" };
  }

  const STEPS = [
    { id: "intro", name: "Start" },
    { id: "profile", name: "New Agent Profile" },
    { id: "biz", name: "Business Entity" },
    { id: "bg", name: "Background Questions" },
    { id: "att", name: "Attestation" },
    { id: "addr", name: "Address History" },
    { id: "docs", name: "AML, E&O & Documents" },
    { id: "carrier", name: "Carrier History" },
    { id: "w9", name: "IRS Form W-9" },
    { id: "eft", name: "Direct Deposit (EFT)" },
    { id: "auth", name: "Signature Authorization" },
    { id: "review", name: "Review & Download" },
  ];

  // Each validator returns [{path|key, msg}]
  const V = {
    intro: () => [],
    profile() {
      const F = S.f, e = [];
      need(["f.first", "f.last", "f.gender", "f.dob", "f.married", "f.cell", "f.dlState", "f.dlNum", "f.addr", "f.city", "f.state", "f.moveIn"]).forEach((p) => e.push({ p, m: "Required" }));
      if (digits(F.ssn).length !== 9) e.push({ p: "f.ssn", m: "Social security number must be 9 digits" });
      if (!/^\S+@\S+\.\S+$/.test(F.email || "")) e.push({ p: "f.email", m: "Enter a valid email address" });
      if (digits(F.zip).length < 5) e.push({ p: "f.zip", m: "Enter a 5-digit ZIP" });
      if (digits(F.cell).length !== 10) e.push({ p: "f.cell", m: "Enter a 10-digit cell phone" });
      if (S.mailDiff) need(["f.mAddr", "f.mCity", "f.mState", "f.mZip"]).forEach((p) => e.push({ p, m: "Required" }));
      return e;
    },
    biz() {
      if (!S.biz) return [];
      const e = need(["f.bizName", "f.taxId", "f.principalName", "f.principalTitle", "f.companyType", "f.bizLicense", "f.bizResState", "f.officePhone", "f.bizEmail", "f.bizAddr", "f.bizCity", "f.bizState", "f.bizZip", "f.bizMoveIn"]).map((p) => ({ p, m: "Required" }));
      return e;
    },
    bg() {
      const e = [];
      for (const q of BG_QUESTIONS) {
        const a = S.bg[q.id];
        if (!a || !a.ans) e.push({ p: `bg.${q.id}.ans`, m: `Question ${q.id}: choose Yes or No` });
        else if (a.ans === "yes" && !(a.text || "").trim()) e.push({ p: `bg.${q.id}.text`, m: `Question ${q.id}: explanation is required for a "Yes" answer` });
      }
      return e;
    },
    att() {
      const e = [];
      if (!S.sigData) e.push({ p: "sig", m: "Save your signature" });
      if (!S.agree.att) e.push({ p: "agree.att", m: "Check the box to attest" });
      if (empty("f.attDate")) e.push({ p: "f.attDate", m: "Date required" });
      return e;
    },
    addr() {
      const e = []; syncAddr();
      S.addrRows.slice(1).forEach((r, i) => ["street", "city", "state", "zip", "moveIn", "moveOut"].forEach((k) => { if (!r[k]) e.push({ p: `addrRows.${i + 1}.${k}`, m: "Required" }); }));
      if (!coverage().ok) e.push({ p: "cov", m: "Your address history must go back 7 years" });
      return e;
    },
    docs() {
      const e = need(["f.amlProvider", "f.amlDate", "f.eoHold", ...LIC.keys(S).map((k) => "f." + LIC.stateKey(k))]).map((p) => ({ p, m: "Required" }));
      if (S.f.eoHold === "Yes" && empty("f.eoProvider")) e.push({ p: "f.eoProvider", m: "E&O provider required" });
      if (S.f.eoHold && !S.agree.eo) e.push({ p: "agree.eo", m: "Sign the E&O line" });
      if (S.f.eoHold && empty("f.eoDate")) e.push({ p: "f.eoDate", m: "E&O date required" });
      if (!S.bypass.docs) ["aml", "eo", ...LIC.keys(S), "dl"].forEach((k) => { if (!S.files[k]) e.push({ p: "file." + k, m: `Attach: ${fileNames()[k]}` }); });
      return e;
    },
    carrier() {
      const e = []; if (empty("f.dateLicensed")) e.push({ p: "f.dateLicensed", m: "Date licensed is required" });
      if (!S.noCarriers) {
        if (!S.carriers.some((c) => c && c.name)) e.push({ p: "carriers.0.name", m: "List at least one carrier, or check “I have never been appointed with a carrier”" });
        S.carriers.forEach((c, i) => { if (c && (c.name || c.release || c.debt || c.imo)) ["name", "release", "debt", "imo"].forEach((k) => { if (!c[k]) e.push({ p: `carriers.${i}.${k}`, m: "Complete this row" }); }); });
      }
      return e;
    },
    w9() {
      const F = S.f, e = need(["f.w9_name", "f.w9_class", "f.w9_addr", "f.w9_city", "f.w9_state", "f.w9_zip"]).map((p) => ({ p, m: "Required" }));
      if (F.w9_class === "llc" && !F.w9_llc) e.push({ p: "f.w9_llc", m: "Choose C, S or P" });
      if (F.w9_class === "other" && empty("f.w9_other")) e.push({ p: "f.w9_other", m: "Describe classification" });
      if (digits(F.w9_tin).length !== 9) e.push({ p: "f.w9_tin", m: "Enter a 9-digit SSN or EIN" });
      if (!S.agree.w9) e.push({ p: "agree.w9", m: "Certify under penalties of perjury" });
      if (!S.sigData) e.push({ p: "sig", m: "Save your signature" });
      if (empty("f.w9Date")) e.push({ p: "f.w9Date", m: "Date required" });
      return e;
    },
    eft() {
      const F = S.f, e = need(["f.eftName", "f.eftType", "f.bank", "f.bankAddr", "f.bankCity", "f.bankState", "f.bankZip"]).map((p) => ({ p, m: "Required" }));
      if (!abaOk(F.routing || "")) e.push({ p: "f.routing", m: "That routing number is not valid — check it against your check" });
      if (!/^\d{4,17}$/.test(F.acct || "")) e.push({ p: "f.acct", m: "Account number must be 4–17 digits" });
      else if (F.acct !== F.acctConfirm) e.push({ p: "f.acctConfirm", m: "Account numbers do not match" });
      if (!S.agree.eft) e.push({ p: "agree.eft", m: "Check the box to authorize" });
      if (empty("f.eftDate")) e.push({ p: "f.eftDate", m: "Date required" });
      if (!S.bypass.docs && !S.files.check) e.push({ p: "file.check", m: `Attach: ${fileNames().check}` });
      return e;
    },
    auth() {
      const e = []; if (!S.agree.auth) e.push({ p: "agree.auth", m: "Check the box to authorize" });
      if (empty("f.authDate")) e.push({ p: "f.authDate", m: "Date required" });
      if (!S.sigData) e.push({ p: "sig", m: "Save your signature" });
      return e;
    },
    review: () => [],
  };

  // ---- Step renderers -------------------------------------------------------------------------------
  const R = {};
  R.intro = () => `<div class="card"><h1>Contracting Agreement</h1>
    <p class="lead">Complete your contracting packet online. When you finish, you download a single PDF named
    <b>${esc(who() === "First Last" ? "First Last" : who())} contracting packet.pdf</b> with every form and attached document already merged in.</p>
    <div class="callout">How to avoid delays in processing your application
      <ul><li>Have these ready as PDF, PNG or JPG files: AML certificate, E&amp;O certificate, state insurance license, driver’s license, and a pre-printed voided check or bank letter.</li>
      <li>You can attach photos (PNG/JPG) directly — we convert them to PDF pages for you.</li>
      <li>Your name and document type are added to every attachment automatically.</li></ul></div>
    <h2>What’s in the packet</h2>
    <table class="cover"><tbody>
    <tr><td><b>New Agent Profile</b></td><td>Personal and contact information used to issue carrier contracts correctly.</td></tr>
    <tr><td><b>Business Entity</b></td><td>Only if contracting as an LLC or corporation.</td></tr>
    <tr><td><b>Background &amp; Legal Questions</b></td><td>Required yes/no disclosures, written explanations and your attestation.</td></tr>
    <tr><td><b>Personal Address History</b></td><td>Your last 7 years of residences.</td></tr>
    <tr><td><b>AML, E&amp;O &amp; Documents</b></td><td>AML training, E&amp;O insurance, state license, driver’s license.</td></tr>
    <tr><td><b>Carrier History</b></td><td>Previous carrier appointments and transfer eligibility dates.</td></tr>
    <tr><td><b>IRS Form W-9</b></td><td>Tax information so commissions are reported and paid correctly.</td></tr>
    <tr><td><b>Direct Deposit (EFT)</b></td><td>Banking information for electronic commission payments.</td></tr>
    <tr><td><b>Signature Authorization</b></td><td>Final authorization to submit contracts on your behalf.</td></tr></tbody></table>
    <div class="note alert" role="alert"><b>Heads up:</b> because nothing is saved, refreshing or closing this page erases your answers. Plan to finish in one sitting. Estimated time: 20–30 minutes.</div></div>`;

  R.profile = () => `<div class="card"><h1>New Agent Profile</h1><p class="lead">Your personal and contact information.</p>
    <div class="grid">
    ${field("Last name", "f.last", { req: 1, ac: "family-name", span: 4 })}${field("First name", "f.first", { req: 1, ac: "given-name", span: 4 })}${field("Middle name", "f.middle", { ac: "additional-name", span: 4 })}
    ${field("Legal name (as it appears on your license)", "f.legalName", { span: 6, ph: [S.f.first, S.f.middle, S.f.last].filter(Boolean).join(" ") || "Auto-filled from your name", hint: "Leave blank to use your first, middle and last name." })}
    ${field("Preferred name", "f.preferredName", { span: 6 })}
    ${field("Social security #", "f.ssn", { req: 1, mask: "ssn", inputmode: "numeric", span: 4, ph: "###-##-####" })}
    ${field("Gender", "f.gender", { req: 1, span: 4, opts: ["Male", "Female", "Other / Prefer not to say"] })}
    ${field("Date of birth", "f.dob", { req: 1, type: "date", ac: "bday", span: 4 })}
    <div class="fld s12"><span>Married? <b class="req">*</b></span>${radios("f.married", [["Yes", "Yes"], ["No", "No"]])}</div>
    ${field("Cell phone", "f.cell", { req: 1, mask: "phone", ac: "tel", type: "tel", span: 4 })}${field("Home phone", "f.home", { mask: "phone", type: "tel", span: 4 })}${field("Fax", "f.fax", { mask: "phone", type: "tel", span: 4 })}
    ${field("Email", "f.email", { req: 1, type: "email", ac: "email", span: 6 })}
    ${states("Driver license state", "f.dlState", { req: 1 })}${field("Driver license #", "f.dlNum", { req: 1, span: 3 })}
    </div>
    <h2>Current residential address</h2><div class="grid">
    ${field("Street address", "f.addr", { req: 1, ac: "street-address", span: 6 })}${field("City", "f.city", { req: 1, ac: "address-level2", span: 3 })}${states("State", "f.state", { req: 1 })}
    ${field("ZIP", "f.zip", { req: 1, mask: "zip", ac: "postal-code", span: 3 })}${field("Move-in date", "f.moveIn", { req: 1, type: "date", span: 4 })}
    <div class="s12">${check("mailDiff", "My mailing address is different from my residence address", { re: 1 })}</div>
    ${S.mailDiff ? `${field("Mailing address", "f.mAddr", { req: 1, span: 6 })}${field("City", "f.mCity", { req: 1, span: 3 })}${states("State", "f.mState", { req: 1 })}${field("ZIP", "f.mZip", { req: 1, mask: "zip", span: 3 })}` : ""}
    </div></div>`;

  R.biz = () => `<div class="card"><h1>Business Entity Information</h1>
    <p class="lead">Complete this section <b>only</b> if you are requesting to be contracted as a business entity (LLC, corporation, etc.). It determines how commission payments are set up.</p>
    ${check("biz", "<b>Yes, I am contracting as a business entity</b>", { re: 1 })}
    ${S.biz ? `<div class="grid">
    ${field("Business name", "f.bizName", { req: 1, span: 6 })}${field("Tax ID (EIN)", "f.taxId", { req: 1, mask: "ein", span: 3 })}${field("Company type", "f.companyType", { req: 1, span: 3, opts: ["Corp", "Partnership", "LLC", "LLP"] })}
    ${field("Principal agent name", "f.principalName", { req: 1, span: 6 })}${field("Principal agent title", "f.principalTitle", { req: 1, span: 6 })}
    ${field("Business license #", "f.bizLicense", { req: 1, span: 4 })}${states("Business resident state", "f.bizResState", { req: 1, span: 4 })}${field("Office phone", "f.officePhone", { req: 1, mask: "phone", type: "tel", span: 4 })}
    ${field("Office fax", "f.officeFax", { mask: "phone", type: "tel", span: 4 })}${field("Business email", "f.bizEmail", { req: 1, type: "email", span: 4 })}${field("Business website", "f.bizWeb", { span: 4 })}
    ${field("Business address", "f.bizAddr", { req: 1, span: 6 })}${field("City", "f.bizCity", { req: 1, span: 3 })}${states("State", "f.bizState", { req: 1 })}
    ${field("ZIP", "f.bizZip", { req: 1, mask: "zip", span: 3 })}${field("Move-in date", "f.bizMoveIn", { req: 1, type: "date", span: 4 })}</div>`
      : `<p class="hint">Not contracting as a business? Just continue — this section is skipped.</p>`}</div>`;

  R.bg = () => `<div class="card"><h1>Background &amp; Legal Questions</h1>
    <p class="lead">Required disclosures used by carriers for compliance review. Answer every question. For any <b>Yes</b>, write an explanation and optionally attach supporting documents — both travel inside your final PDF.</p>
    ${BG_QUESTIONS.map((q) => { const a = S.bg[q.id] || {}; return `<div class="q${q.sub ? " sub" : ""}" id="q_${q.id}">
      <div class="qt"><b>${q.id}.</b> ${esc(q.t)}</div>
      <div class="yn"><label><input type="radio" name="bg.${q.id}.ans" data-k="bg.${q.id}.ans" data-re="1" value="yes"${a.ans === "yes" ? " checked" : ""}> Yes</label>
      <label><input type="radio" name="bg.${q.id}.ans" data-k="bg.${q.id}.ans" data-re="1" value="no"${a.ans === "no" ? " checked" : ""}> No</label></div>
      ${a.ans === "yes" ? `<div class="expl"><div class="grid">${field(`Explanation for question ${q.id}`, `bg.${q.id}.text`, { area: 1, req: 1, span: 12, ph: "Describe what happened, when, and the outcome." })}</div>${bgFiles(q.id)}</div>` : ""}</div>`; }).join("")}
    </div>`;

  R.att = () => `<div class="card"><h1>Agent Attestation</h1>
    <div class="callout">${esc(ATTESTATION)}</div>
    ${signBlock("att", "attDate", "<b>I attest</b> that the information I have provided is true to the best of my knowledge, and I apply my signature above.")}</div>`;

  R.addr = () => {
    syncAddr(); const c = coverage();
    return `<div class="card"><h1>Personal Address History</h1>
    <p class="lead">Provide your residence history for the last 7 years, starting with your current address and working back.</p>
    <div class="rowcard"><h3>Current address (from your profile)</h3><div>${esc([S.f.addr, S.f.city, S.f.state, S.f.zip].filter(Boolean).join(", "))}<br><small class="hint">Moved in ${fmt(S.f.moveIn) || "—"}</small></div></div>
    ${S.addrRows.slice(1).map((r, n) => { const i = n + 1; return `<div class="rowcard"><h3>Previous address ${i}<button type="button" class="btn sm" data-act="delAddr" data-i="${i}">Remove</button></h3><div class="grid">
      ${field("Home address", `addrRows.${i}.street`, { req: 1, span: 6 })}${field("City", `addrRows.${i}.city`, { req: 1, span: 3 })}${states("State", `addrRows.${i}.state`, { req: 1 })}
      ${field("ZIP", `addrRows.${i}.zip`, { req: 1, mask: "zip", span: 3 })}${field("Move-in date", `addrRows.${i}.moveIn`, { req: 1, type: "date", span: 4 })}${field("Move-out date", `addrRows.${i}.moveOut`, { req: 1, type: "date", span: 4 })}</div></div>`; }).join("")}
    <div class="sigrow"><button type="button" class="btn" data-act="addAddr">+ Add a previous address</button></div>
    <div id="cov" class="note">${covText(c)}</div></div>`;
  };
  function covText(c) {
    return c.ok ? `✓ Your history goes back to ${fmt(c.earliest)} — that covers the required 7 years.`
      : `Your history currently goes back to <b>${c.earliest ? fmt(c.earliest) : "(no dates yet)"}</b>. Add previous addresses until you reach <b>${fmt(c.need7)}</b> or earlier.`;
  }

  R.docs = () => `<div class="card"><h1>AML, E&amp;O &amp; Required Documents</h1>
    <h2>Anti-Money Laundering Training (AML)</h2>
    <p class="lead">AML training is required by most carriers. Provide details of your most recent AML course. If you have not completed one within the past 2 years, you will need to do so. <b>Contracts will not be sent to carriers before AML is complete.</b></p>
    <div class="grid">${field("AML provider", "f.amlProvider", { req: 1, span: 8 })}${field("Completion date", "f.amlDate", { req: 1, type: "date", span: 4 })}</div>
    ${fileSlot("aml", "AML certificate", "PDF, PNG or JPG")}
    <h2>Errors &amp; Omissions Insurance (E&amp;O)</h2>
    <p class="lead">E&amp;O insurance is required for all new agents. More information: <a href="https://www.360coveragepros.com/unitrust/errors-and-omissions" target="_blank" rel="noopener">www.360coveragepros.com/unitrust/errors-and-omissions</a></p>
    <div class="fld s12"><span>Do you currently hold E&amp;O coverage? <b class="req">*</b></span>${radios("f.eoHold", [["Yes", "Yes"], ["No", "No"]], { re: 1 })}</div>
    ${S.f.eoHold === "Yes" ? `<div class="grid">${field("Provider", "f.eoProvider", { req: 1, span: 8 })}</div>` : ""}
    ${S.f.eoHold === "No" ? `<div class="note">E&amp;O is required for all new agents. You can continue, but your contracts cannot be processed until coverage is in place.</div>` : ""}
    ${S.f.eoHold ? signBlock("eo", "eoDate", "I apply my signature to the E&amp;O section.") : ""}
    ${fileSlot("eo", "E&O certificate", "PDF, PNG or JPG")}
    <h2>Additional required documentation</h2>
    ${LIC.keys(S).map((k, i) => `<div class="rowcard"><h3>${i ? "Additional state license " + (i + 1) : "State insurance license"}${i ? `<button type="button" class="btn sm" data-act="rmlic" data-i="${i}">Remove</button>` : ""}</h3>
      <div class="grid">${states("State of insurance license", "f." + LIC.stateKey(k), { req: 1, span: 4 })}</div>
      ${fileSlot(k, "State insurance license" + (i ? " " + (i + 1) : ""), `Will be saved as “${esc(fileNames()[k].replace(/\.pdf$/i, ""))}”`)}</div>`).join("")}
    ${LIC.keys(S).length < LIC.max ? `<div class="sigrow"><button type="button" class="btn" data-act="addlic">+ Add another state license</button></div>` : ""}
    ${fileSlot("dl", "Unexpired driver’s license", "Make sure it is right side up")}
    <div class="note alert release" role="alert"><b>Missing documents will cause delays!</b><br>Upload right-side-up documents only. Sideways or upside-down files will be sent back and delay your contracting.</div>
    ${check("bypass.docs", "I understand missing documents will delay my application — let me continue without attaching every document.")}</div>`;

  R.carrier = () => `<div class="card"><h1>Carrier History</h1>
    <p class="lead">Required for all licensed agents who have previously been appointed with life insurance carriers. We use this to assess eligibility for new contracts. Contact each carrier you were contracted with to gather the details.</p>
        <div class="note alert release" role="alert"><b>IMPORTANT! Please cancel or terminate any current contracts before continuing contracting with UniTrust Financial Group.</b></div>
    <div class="note alert release" role="alert"><b>Critical step: ask your carrier for your release eligibility date.</b><br>Use this exact wording:<br>
      <b class="quote">“When am I eligible to transfer to a new IMO without a signed release from my current or previous IMO?”</b></div>
    <div class="grid">${field("Your name", "f.legalName", { span: 8, ro: 1, ph: who(), hint: "From your profile" })}${field("Date licensed", "f.dateLicensed", { req: 1, type: "date", span: 4 })}</div>
    ${check("noCarriers", "I have never been appointed with a carrier", { re: 1 })}
    ${S.noCarriers ? "" : S.carriers.map((c, i) => `<div class="rowcard"><h3>Carrier ${i + 1}${S.carriers.length > 1 ? `<button type="button" class="btn sm" data-act="delCarrier" data-i="${i}">Remove</button>` : ""}</h3><div class="grid">
      ${field("Carrier name", `carriers.${i}.name`, { span: 6 })}${field("Release date", `carriers.${i}.release`, { type: "date", span: 3 })}
      ${field("Current carrier debt? If so, how much?", `carriers.${i}.debt`, { span: 6, ph: "None, or amount" })}
      ${field("Previous IMO / Agency", `carriers.${i}.imo`, { span: 6, hint: "The top-line marketer, IMO, or brokerage you held contracts with." })}</div></div>`).join("")}
    ${S.noCarriers ? "" : `<div class="sigrow"><button type="button" class="btn" data-act="addCarrier">+ Add another carrier</button></div>`}

</div>`;

  R.w9 = () => {
    const F = S.f, cls = F.w9_class;
    const opt = (v, t) => `<label><input type="radio" name="f.w9_class" data-k="f.w9_class" data-re="1" value="${v}"${cls === v ? " checked" : ""}> ${t}</label>`;
    return `<div class="card"><h1>IRS Form W-9</h1>
    <div class="callout">UniTrust Financial Group is not responsible for errors or for providing guidance in completing this W-9 form; it is your responsibility to ensure all information is accurate. The W-9 helps ensure you are paid correctly and on time by allowing us to properly report your commissions and bonuses under your name.
      <div class="hint"><br>Instructions: https://www.irs.gov/forms-pubs/about-form-w-9</div></div>
    <p class="lead">Your answers are placed on the official W-9 (Rev. March 2024) page in your packet.</p>
    <div class="grid">
    ${field("1 · Name of entity/individual", "f.w9_name", { req: 1, span: 6, hint: "As shown on your income tax return." })}
    ${field("2 · Business / disregarded entity name", "f.w9_biz", { span: 6, hint: "Only if different from line 1." })}</div>
    <h2>3a · Federal tax classification (check one)</h2>
    <div class="opts">${opt("individual", "Individual / sole proprietor")}${opt("c", "C corporation")}${opt("s", "S corporation")}${opt("partnership", "Partnership")}${opt("trust", "Trust / estate")}${opt("llc", "LLC")}${opt("other", "Other")}</div>
    ${cls === "llc" ? `<div class="grid">${field("LLC tax classification (C = C corp, S = S corp, P = Partnership)", "f.w9_llc", { req: 1, span: 6, opts: ["C", "S", "P"] })}</div>` : ""}
    ${cls === "other" ? `<div class="grid">${field("Other (see IRS instructions)", "f.w9_other", { req: 1, span: 6 })}</div>` : ""}
    ${["partnership", "trust"].includes(cls) || (cls === "llc" && F.w9_llc === "P") ? `<div class="note">${check("f.w9_3b", "<b>3b ·</b> I have any foreign partners, owners, or beneficiaries (see W-9 instructions).")}</div>` : ""}
    <div class="grid">${field("4 · Exempt payee code (if any)", "f.w9_exempt", { span: 6 })}${field("4 · FATCA reporting code (if any)", "f.w9_fatca", { span: 6 })}
    ${field("5 · Address (number, street, apt. or suite no.)", "f.w9_addr", { req: 1, span: 6 })}${field("6 · City", "f.w9_city", { req: 1, span: 3 })}${states("State", "f.w9_state", { req: 1, span: 2 })}${field("ZIP", "f.w9_zip", { req: 1, mask: "zip", span: 3 })}
    ${field("7 · List account number(s) here (optional)", "f.w9_acct", { span: 6 })}</div>
    <h2>Part I · Taxpayer Identification Number (TIN)</h2>
    <div class="opts"><label><input type="radio" name="f.w9_tinType" data-k="f.w9_tinType" data-re="1" value="ssn"${F.w9_tinType !== "ein" ? " checked" : ""}> Social security number</label>
      <label><input type="radio" name="f.w9_tinType" data-k="f.w9_tinType" data-re="1" value="ein"${F.w9_tinType === "ein" ? " checked" : ""}> Employer identification number</label></div>
    <div class="grid">${field(F.w9_tinType === "ein" ? "EIN" : "SSN", "f.w9_tin", { req: 1, span: 4, mask: F.w9_tinType === "ein" ? "ein" : "ssn", inputmode: "numeric" })}</div>
    <h2>Part II · Certification</h2>
    <p class="hint">Under penalties of perjury, I certify that: 1. The number shown on this form is my correct taxpayer identification number (or I am waiting for a number to be issued to me); and 2. I am not subject to backup withholding because (a) I am exempt from backup withholding, or (b) I have not been notified by the IRS that I am subject to backup withholding as a result of a failure to report all interest or dividends, or (c) the IRS has notified me that I am no longer subject to backup withholding; and 3. I am a U.S. citizen or other U.S. person; and 4. The FATCA code(s) entered on this form (if any) indicating that I am exempt from FATCA reporting is correct. <b>Certification instructions:</b> You must cross out item 2 above if you have been notified by the IRS that you are currently subject to backup withholding because you have failed to report all interest and dividends on your tax return.</p>
    ${signBlock("w9", "w9Date", "<b>I certify</b> the statements above under penalties of perjury, and apply my signature to the W-9.")}</div>`;
  };

  R.eft = () => `<div class="card"><h1>Electronic Funds Transfer (Direct Deposit)</h1>
    <div class="note alert release" role="alert"><b>Don’t skip the upload!</b> This page needs a voided check or bank letter. The upload box is in the middle of the page, just above your signature.</div>
    <div class="callout">Starter checks and deposit slips will not be accepted. Carriers require a pre-printed voided check AND the check number must be over 100 — or a signed letter from a bank representative must accompany this form. The account holder’s name, routing number, and account number must be pre-printed (not handwritten) on your document.</div>
    <div class="grid">
    ${field("Account holder name — must match the name on the voided check", "f.eftName", { req: 1, span: 8 })}
    <div class="fld s4"><span>Account type <b class="req">*</b></span>${radios("f.eftType", [["Checking", "Checking"], ["Savings", "Savings"]])}</div>
    ${field("Routing #", "f.routing", { req: 1, mask: "routing", inputmode: "numeric", span: 4, hint: "9 digits, bottom-left of your check" })}
    ${field("Account number", "f.acct", { req: 1, mask: "digits", inputmode: "numeric", span: 4 })}${field("Confirm account number", "f.acctConfirm", { req: 1, mask: "digits", inputmode: "numeric", span: 4, hint: "Not printed in the packet — only used to catch typos" })}
    ${field("Financial institution name", "f.bank", { req: 1, span: 12 })}
    ${field("Branch address", "f.bankAddr", { req: 1, span: 6 })}${field("City", "f.bankCity", { req: 1, span: 3 })}${states("State", "f.bankState", { req: 1 })}${field("ZIP", "f.bankZip", { req: 1, mask: "zip", span: 3 })}</div>
    <h2>Upload your voided check or bank letter</h2>
    <div class="note alert release" role="alert"><b>Required: you cannot continue until you upload a voided check or bank letter here.</b><br>Attach it in the box below, before you sign.</div>
    ${fileSlot("check", "Voided check or bank letter", "Pre-printed name, routing and account number")}
    <p class="hint">${esc(EFT_AUTH)}</p>
    ${signBlock("eft", "eftDate", "<b>I authorize</b> the Company to initiate credit entries as described above, and apply my signature.")}
</div>`;

  R.auth = () => `<div class="card"><h1>Signature Authorization</h1>
    <p class="lead">Please read this authorization, sign, and continue.</p>
    <div class="note"><b>I, ${esc(S.f.legalName || who())},</b> ${esc(SIGAUTH_BODY)}</div>
    ${signBlock("auth", "authDate", "<b>I have read and agree</b> to this Signature Authorization.")}</div>`;

  R.review = () => {
    syncAddr();
    const names = fileNames();
    const rows = STEPS.slice(1, -1).map((s, i) => ({ s, errs: V[s.id]() }));
    const allOk = rows.every((r) => r.errs.length === 0);
    const bgYes = BG_QUESTIONS.filter((q) => (S.bg[q.id] || {}).ans === "yes").length;
    const attach = [["aml", "AML certificate"], ["eo", "E&O certificate"], ...LIC.keys(S).map((k, i) => [k, "State license" + (LIC.keys(S).length > 1 ? " " + (i + 1) : "")]), ["dl", "Driver’s license"], ["check", "Voided check / bank letter"]];
    return `<div class="card"><h1>Review &amp; Download</h1>
      <p class="lead">Check the status below, then generate your packet. The PDF is built right here in your browser.</p>
      <ul class="checklist">${rows.map(({ s, errs }) => `<li><span class="ic ${errs.length ? "no" : "ok"}">${errs.length ? "!" : "✓"}</span><span><b>${esc(s.name)}</b>${errs.length ? ` — <a href="#" data-act="goto" data-id="${s.id}">needs attention</a>` : s.id === "bg" ? ` — ${bgYes ? bgYes + " “Yes” answer(s) with explanations" : "all “No”"}` : ""}</span></li>`).join("")}</ul>
      <h2>Documents that will be merged in</h2>
      <ul class="checklist">${attach.map(([k, t]) => `<li><span class="ic ${S.files[k] ? "ok" : "no"}">${S.files[k] ? "✓" : "!"}</span><span><b>${t}</b> — ${S.files[k] ? esc(names[k]) : "not attached"}</span></li>`).join("")}</ul>
      <div class="note">Your download is a ZIP containing <b>${esc(who())} contracting packet.pdf</b> plus each document as its own PDF. It contains your Social Security number and bank details — keep your copy somewhere secure.</div>
      ${busy ? `<p class="big"><progress></progress><br>${esc(busy)}…</p>` : ""}
      <div class="sigrow"><button type="button" class="btn red" data-act="generate"${busy || !allOk ? " disabled" : ""}>${result ? "Regenerate packet" : "Create my packet"}</button></div>
      ${!allOk ? `<p class="hint">Finish the sections marked “needs attention” to enable download.</p>` : ""}
      <div class="error" id="genErr" hidden></div>
      ${result ? `<div class="result"><h2>Your packet is ready</h2>
        <p class="meta"><b>${esc(result.fileName)}</b><br>${result.pages} pages · ${(result.zipSize / 1048576).toFixed(1)} MB</p>
        ${testSendOn() ? `<div class="submitbox" id="submitBox"><p><b>Last step:</b> submit your packet to UniTrust Financial Group.</p>
          <div class="sigrow"><button type="button" class="btn red big" data-act="testsend">Submit my packet to UniTrust</button></div>
          <div class="hint" id="sendMsg" role="status"></div></div>`
        : `<div class="note testing"><b>This site is in testing mode and cannot send email for real.</b> Your packet has not been sent to anyone. Download your files below.</div>`}
        <h3>${testSendOn() ? "Keep a copy for your records" : "Download your packet"}</h3>
        <div class="sigrow"><a class="btn primary" href="${result.zipUrl}" download="${esc(result.zipName)}" data-act="downloaded">⬇ Download ZIP</a>
        <a class="btn" href="${result.url}" download="${esc(result.fileName)}" data-act="downloaded">Download PDF only</a>
        <a class="btn" href="${result.url}" target="_blank" rel="noopener">Preview</a></div>
        <p class="hint">The ZIP holds the full packet plus each document as its own PDF (${result.zipCount} files). Nothing is saved on this site. When you close this page your information is gone, so download your copy now.</p>
        <details class="fp"><summary>Verification details</summary><p class="hint">File fingerprint (SHA-256) of the packet PDF:<br><code class="mono">${result.fingerprint}</code></p></details></div>` : ""}</div>`;
  };

  // ---- Shell rendering ------------------------------------------------------------------------------
  function enter(i) {
    const F = S.f, t = today();
    ["attDate", "eoDate", "w9Date", "eftDate", "authDate"].forEach((k) => { if (F[k] == null) F[k] = t; });
    if (!F.legalName) F.legalName = [F.first, F.middle, F.last].filter(Boolean).join(" ");
    const id = STEPS[i].id;
    if (id === "w9") {
      if (F.w9_name == null) F.w9_name = F.legalName;
      if (F.w9_biz == null && S.biz) F.w9_biz = F.bizName;
      if (F.w9_addr == null) { F.w9_addr = F.addr; F.w9_city = F.city; F.w9_state = F.state; F.w9_zip = F.zip; }
      if (F.w9_tin == null) { F.w9_tinType = S.biz && F.taxId ? "ein" : "ssn"; F.w9_tin = S.biz && F.taxId ? F.taxId : F.ssn; }
    }
    if (id === "eft" && F.eftName == null) F.eftName = F.legalName;
  }

  function renderSteps() {
    $("#steps").innerHTML = `<div class="mobilebar">Step ${step + 1} of ${STEPS.length}: ${esc(STEPS[step].name)}<br><progress max="${STEPS.length - 1}" value="${step}"></progress></div>
      <ol>${STEPS.map((s, i) => `<li><button type="button" data-act="go" data-i="${i}" class="${i === step ? "cur" : i < step || i <= maxStep && i !== step ? "done" : ""}"${i > maxStep ? " disabled" : ""}${i === step ? ' aria-current="step"' : ""}><span class="num">${i < step ? "✓" : i + 1}</span>${esc(s.name)}</button></li>`).join("")}</ol>`;
  }
  function renderNav() {
    const last = step === STEPS.length - 1;
    $("#nav").innerHTML = `<button type="button" class="btn" data-act="back"${step === 0 ? " hidden" : ""}>← Back</button>${last ? "<span></span>" : `<button type="button" class="btn primary" data-act="next">${step === 0 ? "Start my packet →" : "Continue →"}</button>`}`;
  }
  function render(keepScroll) {
    const y = window.scrollY, ae = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.k : null;
    $("#app").innerHTML = R[STEPS[step].id]();
    renderSteps(); renderNav(); initPad();
    if (keepScroll) window.scrollTo(0, y);
    if (ae) { const el = document.querySelector(`[data-k="${ae}"]`); if (el && (el.type === "radio" || el.type === "checkbox")) el.focus({ preventScroll: true }); }
  }
  function showErrors(errs) {
    document.querySelectorAll(".bad").forEach((n) => n.classList.remove("bad"));
    document.querySelectorAll(".error").forEach((n) => n.remove());
    if (!errs.length) return;
    errs.forEach((e) => { const el = document.querySelector(`[data-k="${e.p}"]`) || document.getElementById("f_" + e.p.replace(/\W/g, "_")) || document.querySelector(`[data-file="${e.p.replace("file.", "")}"]`); if (el) el.classList.add("bad"); });
    const uniq = []; errs.forEach((e) => { if (e.m !== "Required" || !uniq.includes("Some required fields are empty (marked in red).")) uniq.push(e.m === "Required" ? "Some required fields are empty (marked in red)." : e.m); });
    const box = document.createElement("div"); box.className = "error"; box.setAttribute("role", "alert");
    box.innerHTML = `<b>Please fix the following to continue:</b><ul>${[...new Set(uniq)].slice(0, 10).map((m) => `<li>${esc(m)}</li>`).join("")}</ul>`;
    $("#app .card").prepend(box);
    const first = document.querySelector(".bad"); box.scrollIntoView({ behavior: "smooth", block: "center" });
    if (first && first.focus) setTimeout(() => first.focus({ preventScroll: true }), 300);
  }
  function go(i) { step = i; maxStep = Math.max(maxStep, i); enter(i); render(); window.scrollTo(0, 0); }
  function next() {
    const errs = V[STEPS[step].id]();
    if (errs.length) return showErrors(errs);
    if (!S.done[STEPS[step].id] && step > 0) { S.done[STEPS[step].id] = 1; logEv(`Completed section: ${STEPS[step].name}`); }
    go(step + 1);
  }

  // ---- Events ----------------------------------------------------------------------------------------------
  document.addEventListener("input", (e) => {
    const t = e.target; if (!t.dataset || !t.dataset.k) return;
    if (t.dataset.mask) { const m = MASKS[t.dataset.mask](t.value); if (m !== t.value) t.value = m; }
    setPath(t.dataset.k, t.type === "checkbox" ? t.checked : t.value);
    t.classList.remove("bad");
    if (/^addrRows|^f\.(addr|moveIn|city|state|zip)$/.test(t.dataset.k) && $("#cov")) $("#cov").innerHTML = covText(coverage());
  });
  // Drag-and-drop onto any upload box (.file): hands the dropped files to that box's file input.
  const dropBox = (e) => { const b = e.target.closest && e.target.closest(".file"); return b && b.querySelector('input[type="file"]') ? b : null; };
  ["dragenter", "dragover"].forEach((ev) => document.addEventListener(ev, (e) => { const b = dropBox(e); if (b && e.dataTransfer && [...(e.dataTransfer.types || [])].includes("Files")) { e.preventDefault(); b.classList.add("dragover"); } }));
  document.addEventListener("dragleave", (e) => { const b = e.target.closest && e.target.closest(".file"); if (b && !b.contains(e.relatedTarget)) b.classList.remove("dragover"); });
  document.addEventListener("drop", (e) => {
    document.querySelectorAll(".file.dragover").forEach((x) => x.classList.remove("dragover"));
    const b = dropBox(e); if (!b || !e.dataTransfer || !e.dataTransfer.files.length) return;
    e.preventDefault();
    const inp = b.querySelector('input[type="file"]'), dt = new DataTransfer();
    [...e.dataTransfer.files].slice(0, inp.multiple ? 20 : 1).forEach((f) => dt.items.add(f));
    inp.files = dt.files; inp.dispatchEvent(new Event("change", { bubbles: true }));
  });
  // Stop the browser from opening a file that is dropped outside an upload box (which would wipe the form).
  ["dragover", "drop"].forEach((ev) => window.addEventListener(ev, (e) => { if (e.dataTransfer && [...(e.dataTransfer.types || [])].includes("Files")) e.preventDefault(); }));

  document.addEventListener("change", async (e) => {
    const t = e.target;
    if (t.dataset && t.dataset.k) {
      const v = t.type === "checkbox" ? t.checked : t.value;
      setPath(t.dataset.k, v);
      if (/^agree\./.test(t.dataset.k) && v) logEv(`Signer applied signature to: ${AGREE_LABELS[t.dataset.k.slice(6)] || t.dataset.k.slice(6)}`);
      if (t.dataset.k === "f.w9_class" && v !== "llc") S.f.w9_llc = S.f.w9_llc || "";
      if (t.dataset.re) render(true);
      return;
    }
    if (t.dataset && (t.dataset.file || t.dataset.bgfile)) {
      const files = [...t.files], key = t.dataset.file || t.dataset.bgfile;
      const errBox = $(t.dataset.file ? ".err-" + key : ".err-bg-" + key);
      for (const f of files) {
        const bad = fileOk(f);
        if (bad) { if (errBox) errBox.textContent = bad; t.value = ""; return; }
        const rec = await readFile(f);
        logEv(`Attached file '${rec.name}' (${Math.round(rec.size / 1024)} KB, ${rec.type})`);
        if (t.dataset.file) S.files[key] = rec;
        else { (S.bg[key] = S.bg[key] || {}).files = (S.bg[key].files || []).concat(rec); }
      }
      render(true);
    }
  });
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-act]"); if (!b) return;
    const a = b.dataset.act;
    if (a === "downloaded") return;
    if (a === "welcomeok") return closeWelcome();
    if (a === "welcomecopy") {
      let ok = false; try { await navigator.clipboard.writeText(location.href); ok = true; } catch (_) {}
      const m = $("#copyMsg"); if (m) m.textContent = ok ? "Link copied. Paste it into an email or message to yourself, then open it on a computer." : "Could not copy automatically — please copy the address from your browser’s address bar.";
      return;
    }
    if (a === "go") return go(+b.dataset.i);
    if (a === "goto") { e.preventDefault(); return go(STEPS.findIndex((s) => s.id === b.dataset.id)); }
    if (a === "next") return next();
    if (a === "back") return go(step - 1);
    if (a === "startover") { if (confirm("Erase everything you entered and start over?")) { window.removeEventListener("beforeunload", warn); location.reload(); } return; }
    if (a === "rmfile") { delete S.files[b.dataset.key]; return render(true); }
    if (a === "rmbg") { S.bg[b.dataset.id].files.splice(+b.dataset.i, 1); return render(true); }
    if (a === "addAddr") { S.addrRows.push({}); return render(true); }
    if (a === "delAddr") { S.addrRows.splice(+b.dataset.i, 1); return render(true); }
    if (a === "addCarrier") { S.carriers.push({}); return render(true); }
    if (a === "delCarrier") { S.carriers.splice(+b.dataset.i, 1); return render(true); }
    if (a === "addlic") { S.nLic = Math.min(LIC.max, (S.nLic || 1) + 1); return render(true); }
    if (a === "rmlic") {
      const keys = LIC.keys(S), i = +b.dataset.i;
      for (let j = i; j < keys.length - 1; j++) { S.files[keys[j]] = S.files[keys[j + 1]]; S.f[LIC.stateKey(keys[j])] = S.f[LIC.stateKey(keys[j + 1])]; }
      const last = keys[keys.length - 1]; delete S.files[last]; delete S.f[LIC.stateKey(last)]; S.nLic = keys.length - 1; return render(true);
    }
    if (a === "resign") { S.resign = true; return render(true); }
    if (/^sig/.test(a)) return sigAction(a);
    if (a === "generate") return generate();
    if (a === "testsend") return testSend(b);
  });

  // ---- Submit: emails the finished ZIP through the Apps Script endpoint set in js/config.js ----
  const testSendOn = () => !!window.MAIL_ENDPOINT;
  if (testSendOn()) { const pv = document.querySelector(".privacy"); if (pv) pv.innerHTML = "<strong>Private by design.</strong> Nothing is stored on this website. Your answers stay in this browser tab and are erased when you close or refresh the page. When you finish, you submit your packet directly to UniTrust by email, and you can download your own copy too."; }
  function toB64(u8) { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); }
  async function testSend(btn) {
    const msg = $("#sendMsg"), say = (t) => { if (msg) msg.textContent = t; };
    if (!result || !testSendOn()) return;
    btn.disabled = true; say("Submitting… this can take up to a minute.");
    try {
      const r = await fetch(window.MAIL_ENDPOINT, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ key: window.MAIL_KEY, filename: result.zipName, who: who(), zip: toB64(result.zipBytes) }) });
      const j = await r.json();
      if (j && j.ok) { const bx = $("#submitBox"); if (bx) { bx.classList.add("sent"); bx.innerHTML = "<p><b>✓ Submitted.</b> UniTrust has received your packet. Please also download your copy below.</p>"; } return; }
      say("Could not submit: " + ((j && j.error) || "unknown error") + ". Please download your ZIP below and email it to contracting@insuratec.org.");
    } catch (err) { say("Could not submit (" + (err && err.message ? err.message : err) + "). Please download your ZIP below and email it to contracting@insuratec.org."); }
    btn.disabled = false;
  }

  async function generate() {
    busy = "Starting"; result = null; render(true);
    try {
      syncAddr();
      if (!S.f.legalName) S.f.legalName = [S.f.first, S.f.middle, S.f.last].filter(Boolean).join(" ");
      const out = await buildPacket(S, (m) => { busy = m; const p = $("#app .big"); if (p) p.lastChild.textContent = m + "…"; });
      const blob = new Blob([out.bytes], { type: "application/pdf" });
      if (result && result.url) URL.revokeObjectURL(result.url);
      const pages = (await PDFLib.PDFDocument.load(out.bytes)).getPageCount();
      const fingerprint = await sha256Hex(out.bytes);
      busy = "Creating ZIP of individual documents"; render(true);
      const z = await buildZip(out, (m) => { busy = m; const p = $("#app .big"); if (p) p.lastChild.textContent = m + "…"; });
      if (result && result.zipUrl) URL.revokeObjectURL(result.zipUrl);
      result = { url: URL.createObjectURL(blob), fileName: out.fileName, bytes: out.bytes, pages, fingerprint,
        zipUrl: URL.createObjectURL(new Blob([z.bytes], { type: "application/zip" })), zipName: out.fileName.replace(/\.pdf$/i, ".zip"), zipSize: z.bytes.length, zipCount: z.count, zipBytes: z.bytes };
      busy = ""; render(true);
      window.scrollTo(0, document.body.scrollHeight);
    } catch (err) {
      busy = ""; render(true);
      const box = $("#genErr");
      if (box) { box.hidden = false; box.textContent = "Sorry — the PDF could not be created: " + (err && err.message ? err.message : err) + ". One of your attached files may be damaged or password-protected; try removing it and re-attaching a fresh copy."; }
      console.error(err);
    }
  }

  const AGREE_LABELS = { att: "Agent Attestation", eo: "E&O section", w9: "IRS Form W-9", eft: "Direct Deposit (EFT)", auth: "Signature Authorization" };
  // ---- Welcome notice: insist on a computer ---------------------------------------------------------
  const onPhone = () => /Android|iPhone|iPod|Mobile/i.test(navigator.userAgent) || (window.matchMedia("(pointer: coarse)").matches && Math.min(screen.width, innerWidth) < 820);
  function showWelcome() {
    const phone = onPhone(), wrap = document.createElement("div");
    wrap.className = "modal-back"; wrap.id = "welcome";
    wrap.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-labelledby="wtitle" tabindex="-1">
      <h2 id="wtitle">Welcome to your contracting packet</h2>
      <p class="big"><b>Please use a computer (laptop or desktop) to complete this packet — not a phone.</b></p>
      <p>The packet has long forms, document uploads, a signature step and a multi-file download that do not work reliably on phones. Using a phone can leave you with lost progress or an incomplete packet.</p>
      ${phone ? `<div class="callout">It looks like you are on a phone. Please open this page on a computer instead.</div>` : ""}
      <p class="hint">Have these ready as PDF, PNG or JPG files: AML certificate, E&amp;O certificate, state insurance license, driver’s license, and a pre-printed voided check or bank letter.</p>
      <div class="sigrow">${phone
        ? `<button type="button" class="btn primary" data-act="welcomecopy">Copy this page’s link to open on a computer</button>`
        : `<button type="button" class="btn primary" data-act="welcomeok" id="welcomeok">I’m on a computer — continue</button>`}</div>
      ${phone ? `<div class="hint" id="copyMsg" role="status"></div><p><button type="button" class="linkbtn" data-act="welcomeok">Continue on this phone anyway (not recommended)</button></p>` : ""}
    </div>`;
    document.body.appendChild(wrap);
    document.querySelector(".shell").inert = true; document.querySelector(".top").inert = true;
    const first = wrap.querySelector("button"); if (first) first.focus();
    wrap.addEventListener("keydown", (e) => {
      if (e.key !== "Tab") return;
      const b = [...wrap.querySelectorAll("button")]; if (!b.length) return;
      const i = b.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); b[b.length - 1].focus(); } else if (!e.shiftKey && i === b.length - 1) { e.preventDefault(); b[0].focus(); }
    });
  }
  function closeWelcome() {
    const w = $("#welcome"); if (w) w.remove();
    document.querySelector(".shell").inert = false; document.querySelector(".top").inert = false;
    const h = $("#app h1"); if (h) { h.tabIndex = -1; h.focus(); }
  }
  const warn = (e) => { if (hasData()) { e.preventDefault(); e.returnValue = ""; } };
  window.addEventListener("beforeunload", warn);

  // Test hook (used only by automated checks; holds no persistence)
  window.__packet = { S, go, render, V, STEPS };
  logEv("Form opened");
  go(0);
  showWelcome();
})();
