// Builds the final contracting packet entirely in the browser with pdf-lib.
  // Multiple state licenses: keys license, license2, license3 ... (state fields licenseState, licenseState2 ...)
  window.LIC = {
    max: 6,
    keys: (S) => Array.from({ length: Math.max(1, Math.min(6, S.nLic || 1)) }, (_, i) => (i ? "license" + (i + 1) : "license")),
    stateKey: (k) => "licenseState" + k.slice(7),
    name(S, who, k) {
      const keys = window.LIC.keys(S), st = (S.f[window.LIC.stateKey(k)] || "ST");
      const dup = keys.slice(0, keys.indexOf(k)).filter((x) => (S.f[window.LIC.stateKey(x)] || "ST") === st).length;
      return `${who} ${st} Life License${dup ? " " + (dup + 1) : ""}.pdf`;
    },
  };
// Nothing is uploaded anywhere; the result is returned as bytes.
(function () {
  const { PDFDocument, StandardFonts, rgb } = PDFLib;

  const NAVY = rgb(0.11, 0.27, 0.52);
  const RED = rgb(0.84, 0.13, 0.15);
  const GRAY = rgb(0.38, 0.38, 0.38);
  const LIGHT = rgb(0.78, 0.78, 0.78);
  const BLACK = rgb(0, 0, 0);
  const WHITE = rgb(1, 1, 1);
  const PW = 612, PH = 792, MX = 36, CW = PW - MX * 2;

  const fmtDate = (v) => {
    if (!v) return "";
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
    return m ? `${m[2]}/${m[3]}/${m[1]}` : v;
  };
  const b64ToBytes = (b64) => {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  };
  const dataUrlToBytes = (u) => b64ToBytes(u.split(",")[1]);

  class Doc {
    constructor(pdf, fonts, logo, sig) {
      this.pdf = pdf; this.f = fonts.reg; this.b = fonts.bold; this.logo = logo; this.sig = sig;
      this.charsets = {
        reg: new Set(this.f.getCharacterSet()),
        bold: new Set(this.b.getCharacterSet()),
      };
    }
    safe(s, bold) {
      const set = bold ? this.charsets.bold : this.charsets.reg;
      s = String(s == null ? "" : s)
        .replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
        .replace(/[–—]/g, "-").replace(/ /g, " ").replace(/[\r\t]/g, " ");
      let out = "";
      for (const ch of s) {
        const cp = ch.codePointAt(0);
        out += ch === "\n" || set.has(cp) ? ch : "?";
      }
      return out;
    }
    // ---- page scaffolding -------------------------------------------------
    newPage(title) {
      this.baseTitle = title;
      this.page = this.pdf.addPage([PW, PH]);
      this.header(title);
      this.footer();
      this.y = PH - 84;
      return this.page;
    }
    cont() {
      const t = /Continued\)$/.test(this.baseTitle) ? this.baseTitle : this.baseTitle + " (Continued)";
      this.newPage(t);
      this.baseTitle = t;
    }
    ensure(h) { if (this.y - h < 52) this.cont(); }
    rr(x, yTop, w, h, r, opts) {
      const p = `M ${r} 0 H ${w - r} Q ${w} 0 ${w} ${r} V ${h - r} Q ${w} ${h} ${w - r} ${h} H ${r} Q 0 ${h} 0 ${h - r} V ${r} Q 0 0 ${r} 0 Z`;
      this.page.drawSvgPath(p, Object.assign({ x, y: yTop }, opts));
    }
    header(title) {
      const pg = this.page;
      const N = 14, bandH = 56;
      for (let i = 0; i < N; i++) {
        const t = i / (N - 1);
        pg.drawRectangle({
          x: 0, y: PH - bandH + (bandH / N) * (N - 1 - i), width: PW, height: bandH / N + 0.6,
          color: rgb(0.04 + 0.30 * t, 0.36 + 0.34 * t, 0.65 + 0.22 * t),
        });
      }
      const pw = 270, ph = 54, px = (PW - pw) / 2, pTop = PH - 8;
      this.rr(px, pTop, pw, ph, 14, { color: WHITE, borderColor: rgb(0.85, 0.88, 0.92), borderWidth: 1 });
      const lw = 84, lh = lw * (100 / 320);
      pg.drawImage(this.logo, { x: (PW - lw) / 2, y: pTop - 6 - lh, width: lw, height: lh });
      this.drawCentered(title, pTop - 46, 13.5, true, NAVY, pw - 20);
    }
    footer() {
      this.rr(28, 40, PW - 56, 24, 7, { color: RED });
      this.drawCentered("If you have any questions about this page, please email contracting@insuratec.org", 29, 8.6, true, WHITE, PW - 70);
    }
    drawCentered(str, y, size, bold, color, maxW) {
      const font = bold ? this.b : this.f;
      str = this.safe(str, bold);
      while (maxW && font.widthOfTextAtSize(str, size) > maxW && size > 6) size -= 0.3;
      const w = font.widthOfTextAtSize(str, size);
      this.page.drawText(str, { x: (PW - w) / 2, y, size, font, color });
    }
    // ---- text helpers --------------------------------------------------------
    wrap(text, bold, size, maxW) {
      const font = bold ? this.b : this.f;
      const lines = [];
      for (const para of this.safe(text, bold).split("\n")) {
        let line = "";
        for (const word of para.split(" ")) {
          const t = line ? line + " " + word : word;
          if (font.widthOfTextAtSize(t, size) <= maxW) { line = t; continue; }
          if (line) lines.push(line);
          // break very long tokens
          let w = word;
          while (font.widthOfTextAtSize(w, size) > maxW) {
            let n = w.length;
            while (n > 1 && font.widthOfTextAtSize(w.slice(0, n), size) > maxW) n--;
            lines.push(w.slice(0, n)); w = w.slice(n);
          }
          line = w;
        }
        lines.push(line);
      }
      return lines;
    }
    para(text, o = {}) {
      const size = o.size || 9, lh = o.lh || size * 1.32, x = o.x == null ? MX : o.x, w = o.w || CW - (x - MX);
      const lines = this.wrap(text, o.bold, size, w);
      for (const ln of lines) {
        this.ensure(lh);
        this.y -= lh;
        this.page.drawText(ln, { x, y: this.y + lh * 0.22, size, font: o.bold ? this.b : this.f, color: o.color || BLACK });
      }
      if (o.after) this.y -= o.after;
    }
    heading(text, o = {}) {
      this.ensure(34);
      this.y -= 8;
      this.page.drawLine({ start: { x: MX, y: this.y }, end: { x: PW - MX, y: this.y }, thickness: 1.2, color: BLACK });
      this.y -= 16;
      this.drawCentered(text, this.y, o.size || 11, true, BLACK, CW);
      this.y -= 12;
    }
    callout(text, o = {}) {
      const size = o.size || 8.8, pad = 8;
      const lines = this.wrap(text, true, size, CW - pad * 2);
      const h = lines.length * size * 1.3 + pad * 2;
      this.ensure(h + 6);
      this.rr(MX, this.y, CW, h, 8, { color: o.color || RED });
      let ty = this.y - pad - size;
      for (const ln of lines) {
        this.page.drawText(ln, { x: MX + pad, y: ty + 1, size, font: this.b, color: WHITE });
        ty -= size * 1.3;
      }
      this.y -= h + 8;
    }
    // A row of labelled fields: [[label, value, fraction], ...]
    fields(items, o = {}) {
      const gap = 10, h = o.h || 28;
      this.ensure(h);
      const total = items.reduce((a, i) => a + (i[2] || 1), 0);
      const avail = CW - gap * (items.length - 1);
      let x = MX;
      const base = this.y - h + 6;
      for (const [label, value, frac] of items) {
        const w = avail * ((frac || 1) / total);
        this.page.drawText(this.safe(label.toUpperCase()), { x, y: this.y - 8, size: 6.2, font: this.b, color: GRAY });
        let size = 9.5, v = this.safe(value);
        while (this.b.widthOfTextAtSize(v, size) > w - 2 && size > 5.5) size -= 0.3;
        if (this.b.widthOfTextAtSize(v, size) > w - 2) {
          while (v.length > 1 && this.b.widthOfTextAtSize(v + "...", size) > w - 2) v = v.slice(0, -1);
          v += "...";
        }
        this.page.drawText(v, { x: x + 1, y: base + 4, size, font: this.b, color: BLACK });
        this.page.drawLine({ start: { x, y: base }, end: { x: x + w, y: base }, thickness: 0.6, color: LIGHT });
        x += w + gap;
      }
      this.y -= h;
    }
    box(x, y, checked, size = 8) {
      this.page.drawRectangle({ x, y, width: size, height: size, borderColor: BLACK, borderWidth: 0.8, color: WHITE });
      if (checked) {
        const o = { thickness: 1.3, color: BLACK };
        this.page.drawLine({ start: { x: x + 1.5, y: y + 1.5 }, end: { x: x + size - 1.5, y: y + size - 1.5 }, ...o });
        this.page.drawLine({ start: { x: x + 1.5, y: y + size - 1.5 }, end: { x: x + size - 1.5, y: y + 1.5 }, ...o });
      }
    }
    async signatureLine(label, dateStr, o = {}) {
      this.ensure(58);
      const sh = 36, w = 260;
      this.y -= 6;
      if (this.sig) {
        const r = Math.min(w / this.sig.width, sh / this.sig.height);
        this.page.drawImage(this.sig, { x: MX + 50, y: this.y - sh, width: this.sig.width * r, height: this.sig.height * r });
      }
      const ly = this.y - sh - 2;
      this.page.drawLine({ start: { x: MX + 50, y: ly }, end: { x: MX + 50 + w, y: ly }, thickness: 0.7, color: BLACK });
      this.page.drawText(this.safe(label), { x: MX, y: ly + 2, size: 7.5, font: this.b, color: BLACK });
      this.page.drawText("DATE", { x: MX + 340, y: ly + 2, size: 7.5, font: this.b, color: BLACK });
      this.page.drawText(this.safe(fmtDate(dateStr)), { x: MX + 372, y: ly + 3, size: 9.5, font: this.b, color: BLACK });
      this.page.drawLine({ start: { x: MX + 370, y: ly }, end: { x: MX + 480, y: ly }, thickness: 0.7, color: BLACK });
      this.y = ly - 14;
    }
    // ---- attachments -----------------------------------------------------------
    async attach(file, label) {
      const stamp = (page, n, total) => {
        const { height } = page.getSize();
        page.drawText(this.safe(`Attachment: ${label}${total > 1 ? `  (page ${n} of ${total})` : ""}`), {
          x: 18, y: height - 12, size: 7, font: this.b, color: rgb(0.45, 0.45, 0.45),
        });
      };
      const isPdf = /pdf/i.test(file.type) || /\.pdf$/i.test(file.name);
      if (isPdf) {
        const src = await PDFDocument.load(file.bytes, { ignoreEncryption: true });
        const pages = await this.pdf.copyPages(src, src.getPageIndices());
        pages.forEach((p, i) => { this.pdf.addPage(p); stamp(p, i + 1, pages.length); });
      } else {
        const isPng = /png/i.test(file.type) || /\.png$/i.test(file.name);
        const img = isPng ? await this.pdf.embedPng(file.bytes) : await this.pdf.embedJpg(file.bytes);
        const page = this.pdf.addPage([PW, PH]);
        const r = Math.min((PW - 72) / img.width, (PH - 96) / img.height, 1.6);
        const w = img.width * r, h = img.height * r;
        page.drawImage(img, { x: (PW - w) / 2, y: (PH - h) / 2 - 8, width: w, height: h });
        stamp(page, 1, 1);
      }
    }
  }

  // --------------------------------------------------------------------------
  async function buildPacket(S, onProgress) {
    const say = (m) => onProgress && onProgress(m);
    const F = S.f;
    const pdf = await PDFDocument.create();
    const fonts = { reg: await pdf.embedFont(StandardFonts.Helvetica), bold: await pdf.embedFont(StandardFonts.HelveticaBold) };
    const logo = await pdf.embedPng(dataUrlToBytes(ASSETS.logo));
    const sig = S.sigData ? await pdf.embedPng(dataUrlToBytes(S.sigData)) : null;
    const d = new Doc(pdf, fonts, logo, sig);
    const first = (F.first || "").trim(), last = (F.last || "").trim();
    const who = `${first} ${last}`.trim();
    const names = {
      aml: `${who} AML.pdf`,
      eo: `${who} E&O.pdf`,
      dl: `${who} DL.pdf`,
      check: `${who} Voided Check.pdf`,
    };
    const licKeys = window.LIC.keys(S);
    for (const k of licKeys) names[k] = window.LIC.name(S, who, k);
    const docKeys = ["aml", "eo", ...licKeys, "dl", "check"];
    const yn = (v) => (v ? "Yes" : "No");
    // Section marks: each part runs from its start page to the next part's start.
    const marks = [];
    const P = (fileName) => marks.push({ name: fileName ? fileName.replace(/[\\/:*?"<>|]/g, "") : null, start: pdf.getPageCount() });

    // ---- Summary ---------------------------------------------------------------
    say("Building summary page");
    P(null);
    d.newPage("Contracting Packet Summary");
    d.fields([["Agent", F.legalName || who, 2], ["Date prepared", fmtDate(new Date().toISOString().slice(0, 10)), 1]]);
    d.y -= 4;
    d.para("This packet was completed on the UniTrust Contracting website and generated entirely in the agent's browser. Attached documents follow the section they belong to.", { size: 9, color: GRAY, after: 8 });
    const bgYes = window.BG_QUESTIONS.filter((q) => S.bg[q.id] && S.bg[q.id].ans === "yes");
    const rows = [
      ["New Agent Profile", "Completed"],
      ["Business Entity", S.biz ? F.bizName || "Completed" : "Not applicable"],
      ["Background & Legal Questions", bgYes.length ? `${bgYes.length} \"Yes\" answer(s): ${bgYes.map((q) => q.id).join(", ")}` : "All answers \"No\""],
      ["Personal Address History", `${(S.addrRows || []).length} address(es)`],
      ["AML Training", F.amlProvider ? `${F.amlProvider} - ${fmtDate(F.amlDate)}` : "-"],
      ["E&O Insurance", F.eoHold === "Yes" ? `Yes - ${F.eoProvider || ""}` : "No"],
      ["Carrier History", S.noCarriers ? "No prior carrier appointments" : `${(S.carriers || []).filter((c) => c.name).length} carrier(s)`],
      ["IRS Form W-9", "Completed"],
      ["Direct Deposit (EFT)", "Completed"],
      ["Signature Authorization", S.agree.auth ? "Signed" : "Not signed"],
    ];
    for (const [a, b] of rows) {
      d.ensure(16); d.y -= 16;
      d.page.drawText(d.safe(a), { x: MX, y: d.y + 3, size: 9.5, font: d.b });
      d.page.drawText(d.safe(b), { x: MX + 200, y: d.y + 3, size: 9.5, font: d.f });
      d.page.drawLine({ start: { x: MX, y: d.y }, end: { x: PW - MX, y: d.y }, thickness: 0.4, color: LIGHT });
    }
    d.y -= 12;
    d.para("Attached documents", { bold: true, size: 10, after: 3 });
    const attList = [];
    for (const q of bgYes) for (const f of (S.bg[q.id].files || [])) attList.push(`Explanation support for question ${q.id}: ${f.name}`);
    for (const k of docKeys) attList.push(`${names[k]} - ${S.files[k] ? "attached" : "NOT ATTACHED"}`);
    for (const a of attList) d.para("-  " + a, { size: 9, lh: 12 });

    // ---- New Agent Profile -----------------------------------------------------
    say("Building profile");
    P(`${who} Agent Profile.pdf`);
    d.newPage("New Agent Profile");
    d.fields([["New Producer / Contracting Agent LEGAL NAME", F.legalName]]);
    d.fields([["New Producer / Contracting Agent PREFERRED NAME", F.preferredName]]);
    d.heading("CONTRACTING AGENT");
    d.fields([["Last name", F.last], ["First name", F.first], ["Middle name", F.middle]]);
    d.fields([["Social security #", F.ssn, 1.2], ["Gender", F.gender, 0.8], ["Date of birth", fmtDate(F.dob), 1], ["Married?", F.married, 0.7]]);
    d.fields([["Cell phone", F.cell], ["Home phone", F.home], ["Fax", F.fax], ["Driver license state", F.dlState, 0.9]]);
    d.fields([["Email", F.email, 1.6], ["Driver license #", F.dlNum, 1.4]]);
    d.fields([["Current residential address", F.addr, 2.4], ["City", F.city, 1.2], ["State", F.state, 0.5], ["Zip", F.zip, 0.7]]);
    d.fields([["Move-in date", fmtDate(F.moveIn), 1]]);
    if (S.mailDiff) d.fields([["Mailing address", F.mAddr, 2.4], ["City", F.mCity, 1.2], ["State", F.mState, 0.5], ["Zip", F.mZip, 0.7]]);
    else d.para("Mailing address: same as residence address.", { size: 8.5, color: GRAY });
    d.heading("BUSINESS ENTITY", { size: 11 });
    if (S.biz) {
      d.fields([["Business name", F.bizName, 2], ["Tax ID", F.taxId, 1], ["Principal agent name", F.principalName, 2]]);
      d.fields([["Principal agent title", F.principalTitle], ["Company type", F.companyType, 1]]);
      d.fields([["Business license #", F.bizLicense], ["Business resident state", F.bizResState, 0.8], ["Office phone", F.officePhone], ["Office fax", F.officeFax]]);
      d.fields([["Business email", F.bizEmail, 1.4], ["Business website", F.bizWeb, 1.6]]);
      d.fields([["Business address", F.bizAddr, 2.4], ["City", F.bizCity, 1.2], ["State", F.bizState, 0.5], ["Zip", F.bizZip, 0.7]]);
      d.fields([["Move-in date", fmtDate(F.bizMoveIn), 1]]);
    } else {
      d.para("Not applicable - contracting as an individual.", { size: 9, color: GRAY });
    }

    // ---- Background questions ----------------------------------------------------
    say("Building background questions");
    P(`${who} Background Questions.pdf`);
    d.newPage("Background & Legal Questions");
    const attachQueue = [];
    for (const q of window.BG_QUESTIONS) {
      const a = S.bg[q.id] || {};
      const ind = q.sub ? 22 : 0, qx = MX + ind, qw = CW - ind - 86;
      const size = 8.4, lh = 10.6;
      const lines = d.wrap(`${q.id}${q.sub ? "." : "."}  ${q.t}`, !q.sub, size, qw);
      d.ensure(lines.length * lh + 14);
      d.y -= 3;
      let ty = d.y - lh + 2;
      for (const ln of lines) { d.page.drawText(ln, { x: qx, y: ty, size, font: q.sub ? d.f : d.b }); ty -= lh; }
      const bx = PW - MX - 70, by = d.y - lh - 0;
      d.box(bx, by + 2, a.ans === "yes"); d.page.drawText("YES", { x: bx + 11, y: by + 3.5, size: 7.5, font: d.b });
      d.box(bx + 36, by + 2, a.ans === "no"); d.page.drawText("NO", { x: bx + 47, y: by + 3.5, size: 7.5, font: d.b });
      d.y -= lines.length * lh + 3;
      if (a.ans === "yes") {
        const el = d.wrap(a.text || "(no explanation provided)", false, 8.4, CW - 40);
        const files = (a.files || []).map((f) => `Attached: ${f.name}`);
        const bh = (el.length + files.length) * 10.6 + 20;
        d.ensure(Math.min(bh, 120));
        d.page.drawText("EXPLANATION", { x: MX + 24, y: d.y - 10, size: 6.5, font: d.b, color: RED });
        d.y -= 14;
        for (const ln of el) { d.ensure(12); d.y -= 10.6; d.page.drawText(ln, { x: MX + 24, y: d.y + 2, size: 8.4, font: d.f, color: rgb(0.1, 0.1, 0.35) }); }
        for (const f of files) { d.ensure(12); d.y -= 10.6; d.page.drawText(d.safe(f), { x: MX + 24, y: d.y + 2, size: 8, font: d.b, color: RED }); }
        d.y -= 4;
        for (const f of a.files || []) attachQueue.push({ file: f, label: `${who} - Explanation for question ${q.id} - ${f.name}` });
      }
    }
    d.ensure(150);
    d.y -= 8;
    d.callout("If You Answered \"YES\" to any of the above questions: explanations (and any supporting documents) for each \"YES\" answer are included in this packet, directly after the attestation below.");
    d.para("AGENT ATTESTATION OF INFORMATION AND ANSWERS:", { bold: true, size: 10, after: 2 });
    d.para(window.ATTESTATION, { size: 9, after: 2 });
    await d.signatureLine("SIGNATURE", S.agree.att ? F.attDate : "");
    say("Attaching explanation documents");
    for (const q of attachQueue) await d.attach(q.file, q.label);

    // ---- Address history -----------------------------------------------------------
    say("Building address history");
    P(`${who} Address History.pdf`);
    d.newPage("Personal Address History");
    d.para("PLEASE PROVIDE RESIDENCE HISTORY FOR THE LAST 7 YEARS. START WITH CURRENT ADDRESS BACK.", { size: 8.5, after: 4 });
    for (const r of S.addrRows || []) {
      d.ensure(70);
      d.fields([["Home address", r.street, 2.6], ["City", r.city, 1.3], ["State", r.state, 0.5], ["Zip", r.zip, 0.7]]);
      d.fields([["Move-in date", fmtDate(r.moveIn), 1], ["Move-out date", r.moveOut ? fmtDate(r.moveOut) : "Present", 1], ["", "", 2.6]], { h: 26 });
      d.y -= 2;
    }

    // ---- AML, E&O -------------------------------------------------------------------
    say("Building AML / E&O");
    P(`${who} AML and E&O Form.pdf`);
    d.newPage("AML, E&O & Required Documentation");
    d.heading("Anti-Money Laundering Training (AML)", { size: 12 });
    d.para("Anti-Money Laundering (AML) training is required by most of our carriers. Contracts will not be sent to the carriers prior to completion of AML.", { size: 8.6, color: GRAY, after: 2 });
    d.fields([["AML provider", F.amlProvider, 1.4], ["Completion date", fmtDate(F.amlDate), 1]]);
    d.para(`AML certificate: ${S.files.aml ? "attached (" + names.aml + ")" : "NOT ATTACHED"}`, { bold: true, size: 9, color: S.files.aml ? NAVY : RED });
    d.heading("Errors And Omissions Insurance (E&O)", { size: 12 });
    d.fields([["Currently hold E&O coverage?", F.eoHold, 1], ["Provider", F.eoProvider, 2]]);
    await d.signatureLine("SIGNATURE", S.agree.eo ? F.eoDate : "");
    d.para(`E&O certificate: ${S.files.eo ? "attached (" + names.eo + ")" : "NOT ATTACHED"}`, { bold: true, size: 9, color: S.files.eo ? NAVY : RED });
    d.heading("Additional Required Documentation", { size: 12 });
    for (const k of licKeys) d.para(`State insurance license (${F[window.LIC.stateKey(k)] || "-"}): ${S.files[k] ? "attached (" + names[k] + ")" : "NOT ATTACHED"}`, { bold: true, size: 9, color: S.files[k] ? NAVY : RED });
    d.para(`Unexpired driver's license: ${S.files.dl ? "attached (" + names.dl + ")" : "NOT ATTACHED"}`, { bold: true, size: 9, color: S.files.dl ? NAVY : RED });
    say("Attaching AML / E&O / license / driver's license");
    for (const k of ["aml", "eo", ...licKeys, "dl"]) if (S.files[k]) { P(names[k]); await d.attach(S.files[k], names[k]); }

    // ---- Carrier history ---------------------------------------------------------------
    say("Building carrier history");
    P(`${who} Carrier Profile.pdf`);
    d.newPage("Carrier History");
    d.fields([["Your name", F.legalName || who, 1.5], ["Date licensed", fmtDate(F.dateLicensed), 1]]);
    d.y -= 2;
    const cols = [{ t: "Carrier Name", w: 150 }, { t: "Release Date", w: 70 }, { t: "Current carrier debt? If so, how much?", w: 150 }, { t: "Previous IMO / Agency", w: 170 }];
    const row = (cells, bold, bg) => {
      const hts = cells.map((c, i) => d.wrap(c, bold, 8.4, cols[i].w - 8).length);
      const h = Math.max(22, Math.max(...hts) * 10.6 + 8);
      d.ensure(h);
      let x = MX;
      cells.forEach((c, i) => {
        d.page.drawRectangle({ x, y: d.y - h, width: cols[i].w, height: h, borderColor: BLACK, borderWidth: 0.7, color: bg || WHITE });
        let ty = d.y - 13;
        for (const ln of d.wrap(c, bold, 8.4, cols[i].w - 8)) { d.page.drawText(ln, { x: x + 4, y: ty, size: 8.4, font: bold ? d.b : d.f }); ty -= 10.6; }
        x += cols[i].w;
      });
      d.y -= h;
    };
    row(cols.map((c) => c.t), true, rgb(0.92, 0.92, 0.92));
    if (S.noCarriers) row(["No prior carrier appointments", "", "", ""]);
    else for (const c of S.carriers || []) row([c.name || "", fmtDate(c.release), c.debt || "", c.imo || ""]);
    d.y -= 10;
    d.callout("IMPORTANT! Please cancel or terminate any current contracts before continuing contracting with UniTrust Financial Group.");

    // ---- W-9 (official IRS page from the packet) ------------------------------------------
    say("Filling W-9");
    P(`${who} W-9.pdf`);
    await fillW9(pdf, d, S, fonts);

    // ---- EFT -----------------------------------------------------------------------------------
    say("Building direct deposit");
    P(`${who} Direct Deposit.pdf`);
    d.newPage("Electronic Funds Transfer");
    d.para("Starter checks and deposit slips will not be accepted. Carriers require a pre-printed voided check AND the check number must be over 100 - or a signed letter from a bank representative must accompany this form. The following information must be pre-printed (cannot be handwritten) on your document: account holder's name, routing number, and account number.", { bold: true, size: 9.2, after: 8 });
    d.fields([["Account holder name - must match the name on the voided check", F.eftName, 2.4], ["Account type", F.eftType, 1]]);
    d.fields([["Routing #", F.routing], ["Account number", F.acct]]);
    d.fields([["Financial institution name", F.bank]]);
    d.fields([["Branch address", F.bankAddr, 2.4], ["City", F.bankCity, 1.2], ["State", F.bankState, 0.5], ["Zip", F.bankZip, 0.7]]);
    d.y -= 6;
    d.para(window.EFT_AUTH, { size: 8.8, after: 4 });
    await d.signatureLine("SIGNATURE", S.agree.eft ? F.eftDate : "");
    d.para(`Voided check or bank letter: ${S.files.check ? "attached (" + names.check + ")" : "NOT ATTACHED"}`, { bold: true, size: 9, color: S.files.check ? NAVY : RED });
    if (S.files.check) { P(names.check); await d.attach(S.files.check, names.check); }

    // ---- Signature authorization ----------------------------------------------------------------
    say("Building signature authorization");
    P(`${who} Signature Authorization.pdf`);
    d.newPage("Signature Authorization");
    d.para("PLEASE READ THIS AUTHORIZATION, SIGN IN THE BOX BELOW AND SUBMIT THIS FORM BY FOLLOWING THE INSTRUCTIONS PROVIDED ON THE COVER PAGE.", { size: 8.8, after: 8 });
    d.para(`I, ${F.legalName || who}, ${window.SIGAUTH_BODY}`, { size: 9.2, lh: 12.4, after: 14 });
    const bw = 340, bh = 112, bx = (PW - bw) / 2, bTop = d.y;
    d.page.drawRectangle({ x: bx, y: bTop - bh, width: bw, height: bh, borderColor: rgb(0.1, 0.3, 0.7), borderWidth: 1 });
    if (S.agree.auth && sig) {
      const r = Math.min((bw - 24) / sig.width, (bh - 24) / sig.height);
      d.page.drawImage(sig, { x: bx + (bw - sig.width * r) / 2, y: bTop - bh + (bh - sig.height * r) / 2, width: sig.width * r, height: sig.height * r });
    }
    d.y = bTop - bh - 16;
    d.fields([["Printed name", F.legalName || who, 2], ["Date", fmtDate(S.agree.auth ? F.authDate : ""), 1]]);

    pdf.setTitle(`${who} contracting packet`);
    pdf.setProducer("UniTrust Contracting Packet (browser-generated)");
    pdf.setCreator("UniTrust Contracting Packet");
    say("Adding completion certificate");
    const preCount = pdf.getPageCount();
    const preHash = await sha256Hex(await pdf.save());
    const attachments = [];
    for (const q of window.BG_QUESTIONS) for (const f of ((S.bg[q.id] || {}).files || [])) attachments.push({ label: `Explanation support, question ${q.id}`, file: f });
    for (const k of docKeys) if (S.files[k]) attachments.push({ label: names[k], file: S.files[k] });
    P(`${who} Completion Certificate.pdf`);
    await addCertificate(pdf, d, fonts, S, { who, preHash, preCount, attachments });
    say("Finalizing");
    const total = pdf.getPageCount();
    const parts = marks.map((m, i) => ({ name: m.name, start: m.start, end: i + 1 < marks.length ? marks[i + 1].start : total }));
    return { parts, who, bytes: await pdf.save(), fileName: `${who} contracting packet.pdf`.replace(/[\\/:*?"<>|]/g, "") };
  }

  // ---- ZIP (store-only; PDFs are already compressed) -------------------------------------
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(u8) { let c = 0xffffffff; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
  function makeZip(files) {
    const enc = new TextEncoder(), out = [], central = [];
    const now = new Date();
    const dtime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
    const ddate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
    let offset = 0;
    for (const f of files) {
      const name = enc.encode(f.name), crc = crc32(f.data), size = f.data.length;
      const lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true);
      lh.setUint16(10, dtime, true); lh.setUint16(12, ddate, true); lh.setUint32(14, crc, true); lh.setUint32(18, size, true); lh.setUint32(22, size, true);
      lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
      out.push(new Uint8Array(lh.buffer), name, f.data);
      const ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true);
      ch.setUint16(12, dtime, true); ch.setUint16(14, ddate, true); ch.setUint32(16, crc, true); ch.setUint32(20, size, true); ch.setUint32(24, size, true);
      ch.setUint16(28, name.length, true); ch.setUint32(42, offset, true);
      central.push(new Uint8Array(ch.buffer), name);
      offset += 30 + name.length + size;
    }
    const cdSize = central.reduce((n, a) => n + a.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
    end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
    const all = out.concat(central, [new Uint8Array(end.buffer)]);
    const buf = new Uint8Array(all.reduce((n, a) => n + a.length, 0)); let o = 0;
    for (const a of all) { buf.set(a, o); o += a.length; }
    return buf;
  }
  // Full packet at the root + one PDF per document inside a "First Last" folder.
  async function buildZip(result, onProgress) {
    const src = await PDFDocument.load(result.bytes);
    const files = [{ name: result.fileName, data: result.bytes }];
    const folder = result.who.replace(/[\\/:*?"<>|]/g, "");
    for (const part of result.parts) {
      if (!part.name || part.end <= part.start) continue;
      onProgress && onProgress(`Splitting: ${part.name}`);
      const doc = await PDFDocument.create();
      const idx = Array.from({ length: part.end - part.start }, (_, i) => part.start + i);
      (await doc.copyPages(src, idx)).forEach((p) => doc.addPage(p));
      files.push({ name: `${folder}/${part.name}`, data: await doc.save() });
    }
    return { bytes: makeZip(files), count: files.length - 1 };
  }

  // ---- Completion certificate ----------------------------------------------------------
  async function sha256Hex(bytes) {
    const buf = await crypto.subtle.digest("SHA-256", bytes);
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  const stamp = (v) => new Date(v).toLocaleString("en-US", { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", timeZoneName: "short" });
  function browserBrief() {
    const u = (typeof navigator !== "undefined" && navigator.userAgent) || "";
    const b = /Edg\//.test(u) ? "Edge" : /OPR\//.test(u) ? "Opera" : /Firefox\//.test(u) ? "Firefox" : /Chrome\//.test(u) ? "Chrome" : /Safari\//.test(u) ? "Safari" : "Unknown browser";
    const o = /iPhone|iPad/.test(u) ? "iOS" : /Android/.test(u) ? "Android" : /Mac OS X/.test(u) ? "Mac" : /Windows/.test(u) ? "Windows" : /Linux/.test(u) ? "Linux" : "unknown system";
    return `${b} via ${o}`;
  }
  async function addCertificate(pdf, d, fonts, S, info) {
    const F = S.f, now = new Date().toISOString();
    const mono = await pdf.embedFont(StandardFonts.Courier);
    const ref = (crypto.randomUUID ? crypto.randomUUID() : [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("")).toUpperCase();
    d.newPage("Completion Certificate");
    const pg = () => d.page;
    const kv = (x, w, y, label, val, isHash) => {
      pg().drawText(d.safe(label), { x, y, size: 7.2, font: d.b }); y -= 10;
      if (isHash) { for (const ln of [val.slice(0, 32), val.slice(32)]) { pg().drawText(ln, { x, y, size: 7.6, font: mono }); y -= 9.5; } }
      else for (const ln of d.wrap(val, false, 8.4, w)) { pg().drawText(d.safe(ln), { x, y, size: 8.4, font: d.f }); y -= 10.5; }
      return y - 4;
    };
    const bar = (x, w, y, text) => { pg().drawRectangle({ x, y: y - 3, width: w, height: 12, color: rgb(0.86, 0.87, 0.9) }); pg().drawText(text, { x: x + 3, y, size: 7.4, font: d.b }); return y - 16; };
    let y = d.y;
    pg().drawRectangle({ x: MX, y: y - 32, width: CW, height: 32, borderColor: BLACK, borderWidth: 1 });
    pg().drawText("REFERENCE NUMBER", { x: MX + 10, y: y - 13, size: 8, font: d.b });
    pg().drawText(ref, { x: MX + 10, y: y - 26, size: 10.5, font: mono });
    y -= 46;
    const LX = MX, RX = MX + 280, CWID = 258;
    let ly = bar(LX, CWID + 2, y, "TRANSACTION DETAILS"), ry = bar(RX, CWID + 2, y, "DOCUMENT DETAILS");
    ly = kv(LX, CWID, ly, "Transaction Type", "Contracting packet completed in a web browser");
    ly = kv(LX, CWID, ly, "Started At", stamp(S.startedAt || now));
    ly = kv(LX, CWID, ly, "Completed At", stamp(now));
    ly = kv(LX, CWID, ly, "Identity Method", "None - signer identity was not verified");
    ly = kv(LX, CWID, ly, `Packet Checksum (SHA-256, pages 1-${info.preCount})`, info.preHash, true);
    ry = kv(RX, CWID, ry, "Document Name", "Contracting Packet - UniTrust Financial Group");
    ry = kv(RX, CWID, ry, "Filename", `${info.who} contracting packet.pdf`);
    ry = kv(RX, CWID, ry, "Pages Before This Certificate", String(info.preCount));
    ry = kv(RX, CWID, ry, "Content Type", "application/pdf");
    ry = kv(RX, CWID, ry, "Attached Documents Merged", String(info.attachments.length));
    ry = kv(RX, CWID, ry, "Generated By", "UniTrust Contracting Packet web app, in the signer's browser");
    y = Math.min(ly, ry) - 6;
    y = bar(MX, CW, y, "SIGNER");
    const sections = [["att", "Agent Attestation", F.attDate], ["eo", "E&O section", F.eoDate], ["w9", "IRS Form W-9", F.w9Date], ["eft", "Direct Deposit (EFT)", F.eftDate], ["auth", "Signature Authorization", F.authDate]].filter((r) => S.agree[r[0]]);
    const c1 = MX, c2 = MX + 170, c3 = MX + 350;
    let a = kv(c1, 160, y, "Name", F.legalName || info.who);
    a = kv(c1, 160, a, "Status", "Signed");
    let b = kv(c2, 170, y, "Signature Type", S.sigType === "typed" ? "Typed" : S.sigType === "drawn" ? "Drawn" : "Drawn / typed");
    b = kv(c2, 170, b, "Browser", browserBrief());
    if (d.sig) { pg().drawText("Signature", { x: c2, y: b, size: 7.2, font: d.b }); const r = Math.min(120 / d.sig.width, 28 / d.sig.height); pg().drawImage(d.sig, { x: c2, y: b - 4 - d.sig.height * r, width: d.sig.width * r, height: d.sig.height * r }); b -= d.sig.height * r + 14; }
    let c = y;
    pg().drawText("Signature Applied To", { x: c3, y: c, size: 7.2, font: d.b }); c -= 10;
    for (const [, name, dt] of sections) { pg().drawText(d.safe(`${name} - ${fmtDate(dt)}`), { x: c3, y: c, size: 8, font: d.f }); c -= 10.5; }
    y = Math.min(a, b, c) - 6;
    d.y = y;
    if (info.attachments.length) {
      d.ensure(60); y = bar(MX, CW, d.y, "ATTACHED DOCUMENTS (SHA-256 OF THE ORIGINAL FILE)"); d.y = y;
      for (const at of info.attachments) {
        d.ensure(14);
        const h = await sha256Hex(at.file.bytes);
        const kb = Math.round((at.file.size || at.file.bytes.length) / 1024);
        let label = d.safe(`${at.label} (${at.file.name}, ${kb} KB)`);
        while (label.length > 8 && d.b.widthOfTextAtSize(label, 7.2) > 300) label = label.slice(0, -2);
        pg().drawText(label, { x: MX + 3, y: d.y, size: 7.2, font: d.b });
        pg().drawText(h, { x: PW - MX - 3 - mono.widthOfTextAtSize(h, 6.4), y: d.y, size: 6.4, font: mono });
        d.y -= 10.5;
      }
    }
    const tzName = new Date(now).toLocaleTimeString("en-US", { timeZoneName: "short" }).split(" ").pop();
    const log = (S.log || []).concat([{ t: now, m: "Packet generated and completion certificate added" }]);
    const colW = CW / 2 - 8, short = (v) => new Date(v).toLocaleString("en-US", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
    const rows = log.map((e) => ({ t: short(e.t), lines: d.wrap(e.m, false, 7, colW - 70) }));
    const hOf = (r) => r.lines.length * 8.6 + 1.5;
    const total = rows.reduce((n, r) => n + hOf(r), 0);
    d.ensure(Math.min(total / 2 + 80, 300));
    y = bar(MX, CW, d.y - 4, `AUDIT LOG (times shown in ${tzName})`);
    const top = y; let acc = 0, split = rows.length;
    for (let i = 0; i < rows.length; i++) { if (acc >= total / 2) { split = i; break; } acc += hOf(rows[i]); }
    const drawCol = (list, x) => {
      let ty = top;
      for (const r of list) {
        pg().drawText(d.safe(r.t), { x, y: ty, size: 6.8, font: d.f });
        r.lines.forEach((ln, i) => pg().drawText(d.safe(ln), { x: x + 66, y: ty - i * 8.6, size: 7, font: d.f }));
        ty -= hOf(r);
      }
      return ty;
    };
    const e1 = drawCol(rows.slice(0, split), MX + 3), e2 = drawCol(rows.slice(split), MX + CW / 2 + 8);
    d.y = Math.min(e1, e2);
    d.ensure(40); d.y -= 2;
    d.para(`This certificate was generated inside the signer's own web browser when this packet was created. It has not been verified by any third party. No IP address, location, or account information was collected, and nothing was uploaded or stored. The packet checksum covers pages 1-${info.preCount} as they were before this page was added; the file's final SHA-256 fingerprint is shown on the download screen.`, { size: 7.2, lh: 9, color: GRAY });
  }

  // Overlay text onto the packet's official W-9 page. Coordinates are in PDF
  // points measured from the top-left (converted below).
  async function fillW9(pdf, d, S, fonts) {
    const F = S.f;
    const src = await PDFDocument.load(b64ToBytes(ASSETS.w9));
    const [page] = await pdf.copyPages(src, [0]);
    pdf.addPage(page);
    const T = (str, x, yTop, size = 9.5, font = fonts.reg) => {
      str = d.safe(str);
      if (!str) return;
      while (font.widthOfTextAtSize(str, size) > 300 && size > 6) size -= 0.3;
      page.drawText(str, { x, y: PH - yTop, size, font, color: rgb(0.05, 0.05, 0.45) });
    };
    const X = (x, yTop) => {
      const o = { thickness: 1.3, color: rgb(0.05, 0.05, 0.45) };
      page.drawLine({ start: { x: x + 1, y: PH - yTop + 1 }, end: { x: x + 7, y: PH - yTop - 5 }, ...o });
      page.drawLine({ start: { x: x + 1, y: PH - yTop - 5 }, end: { x: x + 7, y: PH - yTop + 1 }, ...o });
    };
    T(F.w9_name, 104, 246);
    T(F.w9_biz, 104, 268);
    // 3a federal tax classification checkboxes (x = left edge of box, y = top)
    const cls = { individual: [101, 291.5], c: [187.5, 291.5], s: [246.5, 291.5], partnership: [309.5, 291.5], trust: [364, 291.5], llc: [101, 302.7], other: [101, 333] };
    if (cls[F.w9_class]) X(...cls[F.w9_class]);
    if (F.w9_class === "llc") T(F.w9_llc, 392, 309, 9.5, fonts.bold);
    if (F.w9_class === "other") T(F.w9_other, 172, 340.5, 8.5);
    if (S.f.w9_3b) X(409.5, 351.5);
    T(F.w9_exempt, 492, 309, 9);
    T(F.w9_fatca, 430, 352, 9);
    T(F.w9_addr, 104, 389);
    T(`${F.w9_city || ""}${F.w9_city ? ", " : ""}${F.w9_state || ""} ${F.w9_zip || ""}`.trim(), 104, 409);
    T(F.w9_acct, 104, 429);
    const digits = String(F.w9_tin || "").replace(/\D/g, "");
    if (F.w9_tinType === "ein") {
      T(digits.slice(0, 2).split("").join(" "), 399, 505.5, 10.5, fonts.bold);
      T(digits.slice(2).split("").join(" "), 441, 505.5, 10.5, fonts.bold);
    } else {
      T(digits.slice(0, 3).split("").join(" "), 395, 466, 10.5, fonts.bold);
      T(digits.slice(3, 5).split("").join(" "), 442, 466, 10.5, fonts.bold);
      T(digits.slice(5).split("").join(" "), 478, 466, 10.5, fonts.bold);
    }
    if (S.agree.w9 && d.sig) {
      const r = Math.min(150 / d.sig.width, 19 / d.sig.height);
      page.drawImage(d.sig, { x: 142, y: PH - 641.5, width: d.sig.width * r, height: d.sig.height * r });
      T(fmtDate(F.w9Date), 388, 638, 9.5);
    }
  }

  window.buildPacket = buildPacket;
  window.sha256Hex = sha256Hex;
  window.buildZip = buildZip;
})();
