import { useState, useEffect, useCallback, useRef } from "react";

// ============================================================
// ImplantChart™ v0.2 — Vercel-ready
// Digital Odontogram for Peri-Implant Research
// EFP 2026 — Villa-Campos O. — USP
// ============================================================

// === STORAGE ADAPTER ===
// Uses localStorage for Vercel; falls back gracefully
const storage = {
  async get(key) {
    try {
      if (typeof window !== "undefined" && window.storage && typeof window.storage.get === "function") {
        return await window.storage.get(key);
      }
      const v = localStorage.getItem("ic_" + key);
      return v ? { key, value: v } : null;
    } catch { return null; }
  },
  async set(key, value) {
    try {
      if (typeof window !== "undefined" && window.storage && typeof window.storage.set === "function") {
        return await window.storage.set(key, value);
      }
      localStorage.setItem("ic_" + key, value);
      return { key, value };
    } catch { return null; }
  },
  async delete(key) {
    try {
      if (typeof window !== "undefined" && window.storage && typeof window.storage.delete === "function") {
        return await window.storage.delete(key);
      }
      localStorage.removeItem("ic_" + key);
      return { key, deleted: true };
    } catch { return null; }
  },
  async list(prefix) {
    try {
      if (typeof window !== "undefined" && window.storage && typeof window.storage.list === "function") {
        return await window.storage.list(prefix);
      }
      const keys = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k.startsWith("ic_" + prefix)) keys.push(k.replace("ic_", ""));
      }
      return { keys };
    } catch { return { keys: [] }; }
  },
};

// === EXPORT UTILITIES ===
function downloadFile(filename, content, type = "text/csv") {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function buildFullData(imp, pat, visits, pb) {
  const rows = [];
  Object.entries(imp).forEach(([pos, im]) => {
    const vList = visits[pos] || [];
    const probData = pb[pos] || {};
    const hasBaseline = probData.pd && probData.pd.some((v) => v);
    const baseRow = {
      patient_id: pat.id, patient_name: ((pat.firstName || "") + " " + (pat.lastName || "")).trim(),
      implant_pos: pos, brand: im.brand || "", system: im.system || "",
      diameter: im.diameter || "", length: im.length || "",
      surface: im.surface || "", connection: im.connection || "",
      placement_timing: im.placementTiming || "", loading_timing: im.loadingTiming || "",
      prosth_type: im.prosthType || "", retention: im.retention || "",
      abutment_type: im.abutmentType || "", abutment_mat: im.abutmentMat || "",
      soft_graft: im.softGraft || "", bone_graft: im.boneGraft || "",
    };
    // Baseline from M2 Parameters
    const blPd = hasBaseline ? (probData.pd || []).map((v) => parseFloat(v) || 0) : [0, 0, 0, 0, 0, 0];
    const blPdMax = Math.max(...blPd);
    const blBlM = parseFloat(probData.blM) || 0;
    const blBlD = parseFloat(probData.blD) || 0;
    if (hasBaseline) {
      rows.push({
        ...baseRow,
        visit_type: "Baseline",
        visit_date: pat.date || "",
        pd_MB: blPd[0], pd_B: blPd[1], pd_DB: blPd[2],
        pd_ML: blPd[3], pd_L: blPd[4], pd_DL: blPd[5],
        pd_max: blPdMax, delta_pd_max: 0,
        bop_count: (probData.bop || []).filter((b) => b).length,
        sop_count: (probData.sop || []).filter((b) => b).length,
        mr_MB: (probData.mr || [])[0] || 0, mr_B: (probData.mr || [])[1] || 0, mr_DB: (probData.mr || [])[2] || 0,
        mr_ML: (probData.mr || [])[3] || 0, mr_L: (probData.mr || [])[4] || 0, mr_DL: (probData.mr || [])[5] || 0,
        bl_mesial: blBlM, bl_distal: blBlD,
        delta_bl_mesial: 0, delta_bl_distal: 0,
        notes: "Baseline (Parameters)",
      });
    }
    // Visits from Monitoring
    vList.forEach((v, idx) => {
      const pdArr = Array.isArray(v.pd) ? v.pd : [0, 0, 0, 0, 0, 0];
      const pdMax = Math.max(...pdArr);
      rows.push({
        ...baseRow,
        visit_type: "Visit " + (idx + 1),
        visit_date: v.dt,
        pd_MB: pdArr[0] || 0, pd_B: pdArr[1] || 0, pd_DB: pdArr[2] || 0,
        pd_ML: pdArr[3] || 0, pd_L: pdArr[4] || 0, pd_DL: pdArr[5] || 0,
        pd_max: pdMax,
        delta_pd_max: hasBaseline ? pdMax - blPdMax : 0,
        bop_count: (Array.isArray(v.bop) ? v.bop : []).filter((b) => b).length,
        sop_count: (Array.isArray(v.sop) ? v.sop : []).filter((b) => b).length,
        mr_MB: (Array.isArray(v.mr) ? v.mr : [])[0] || 0, mr_B: (Array.isArray(v.mr) ? v.mr : [])[1] || 0, mr_DB: (Array.isArray(v.mr) ? v.mr : [])[2] || 0,
        mr_ML: (Array.isArray(v.mr) ? v.mr : [])[3] || 0, mr_L: (Array.isArray(v.mr) ? v.mr : [])[4] || 0, mr_DL: (Array.isArray(v.mr) ? v.mr : [])[5] || 0,
        bl_mesial: v.blM || 0, bl_distal: v.blD || 0,
        delta_bl_mesial: hasBaseline ? (v.blM || 0) - blBlM : 0,
        delta_bl_distal: hasBaseline ? (v.blD || 0) - blBlD : 0,
        notes: v.notes || "",
      });
    });
    if (!hasBaseline && !vList.length) {
      rows.push({ ...baseRow, visit_type: "", visit_date: "", pd_MB: "", pd_B: "", pd_DB: "", pd_ML: "", pd_L: "", pd_DL: "", pd_max: "", delta_pd_max: "", bop_count: "", sop_count: "", mr_MB: "", mr_B: "", mr_DB: "", mr_ML: "", mr_L: "", mr_DL: "", bl_mesial: "", bl_distal: "", delta_bl_mesial: "", delta_bl_distal: "", notes: "" });
    }
  });
  return rows;
}

function exportCSV(imp, pat, visits, pb, df, pstd, risk) {
  const rows = buildFullData(imp, pat, visits, pb);
  if (!rows.length) return alert("No data to export.");
  const headers = Object.keys(rows[0]);
  const csv = [headers.join(","), ...rows.map((r) => headers.map((h) => `"${String(r[h] ?? "").replace(/"/g, '""')}"`).join(","))].join("\n");
  downloadFile(`ImplantChart_${pat.id || "export"}_${new Date().toISOString().slice(0, 10)}.csv`, csv);
}

function exportJSON(imp, pat, visits, pb, df, pstd, risk, riskLevel) {
  const data = { patient: pat, implants: imp, probing: pb, boneDefects: df, pstd, riskFactors: risk, riskLevel, visits };
  downloadFile(`ImplantChart_${pat.id || "export"}_${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data, null, 2), "application/json");
}

function exportREDCap(imp, pat, visits, pb) {
  const rows = buildFullData(imp, pat, visits, pb);
  if (!rows.length) return alert("No data to export.");
  const headers = Object.keys(rows[0]);
  const csv = [headers.join(","), ...rows.map((r) => headers.map((h) => `"${String(r[h] ?? "").replace(/"/g, '""')}"`).join(","))].join("\n");
  downloadFile(`ImplantChart_REDCap_${pat.id || "export"}.csv`, csv);
}

// === COLORS ===
const C = {
  bg: "#F8FAFB", card: "#FFF", p: "#0F5B8C", pL: "#E8F2F8", a: "#00A67E", aL: "#E6F7F2",
  d: "#DC3545", dL: "#FDE8EA", w: "#F0AD4E", wL: "#FFF5E6", t: "#1A2B3C", tm: "#6B7C8D",
  b: "#E2E8F0", hd: "#0C3D5F",
};

const MODS = [
  { id: "odontogram", l: "Odontogram", i: "\u{1F9B7}" },
  { id: "probing", l: "Clinical Parameters", i: "\u{1F4CA}" },
  { id: "bone", l: "Bone Defects", i: "\u{1F9B4}" },
  { id: "pstd", l: "PSTD", i: "\u{1F52C}" },
  { id: "risk", l: "Risk Factors", i: "\u26A0\uFE0F" },
  { id: "monitor", l: "Monitoring", i: "\u{1F4C8}" },
];

const TU = [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28];
const TL = [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38];
const SITES = ["MB", "B", "DB", "ML", "L", "DL"];

// === SHARED COMPONENTS ===
function Bdg({ children, color = C.p, bg }) {
  return (
    <span style={{ display: "inline-block", padding: "2px 8px", borderRadius: 10, fontSize: 12, fontWeight: 700, color, background: bg || C.pL }}>
      {children}
    </span>
  );
}

function Alrt({ type = "info", children }) {
  const s = { danger: { bg: C.dL, b: C.d, c: "#8B1A2B" }, warning: { bg: C.wL, b: C.w, c: "#7A5B1E" }, success: { bg: C.aL, b: C.a, c: "#006B50" }, info: { bg: C.pL, b: C.p, c: C.p } }[type];
  return (
    <div style={{ padding: "8px 12px", borderRadius: 8, borderLeft: `4px solid ${s.b}`, background: s.bg, color: s.c, fontSize: 12, marginBottom: 10 }}>
      {children}
    </div>
  );
}

function Tooth({ n, imp, sel, setSel }) {
  const ii = imp[n];
  const is = sel === n;
  return (
    <div
      onClick={() => setSel(n)}
      style={{
        width: 34, height: 40, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
        cursor: "pointer", borderRadius: 5, fontSize: 12, fontWeight: 600,
        background: ii ? C.a : is ? C.p : "#F1F5F9",
        color: ii || is ? "#FFF" : C.t,
        border: `2px solid ${ii ? C.a : is ? C.p : C.b}`,
        transition: "all 0.15s ease",
      }}
    >
      <span style={{ fontSize: 12 }}>{ii ? "\u2B21" : "\u25B3"}</span>
      <span>{n}</span>
    </div>
  );
}

// === IMPLANT DATA CONSTANTS ===
const SYSTEMS = {
  Straumann: ["BL", "BLT", "BLX", "TL", "TLX", "Standard", "Standard Plus", "Roxolid SLActive"],
  Nobel: ["NobelActive", "N1", "NobelParallel CC", "NobelReplace CC", "NobelReplace Tapered", "Brånemark System", "NobelSpeedy"],
  Bicon: ["Short Implant", "Integra-CP", "MAX 2.5"],
  "Dentsply Sirona": ["Astra EV", "Ankylos C/X", "Xive", "Xive S plus", "Frialit-2", "Friadent"],
  Zimvie: ["T3", "TSV", "Encode", "Tapered Screw-Vent", "Advent", "SwissPlus", "Calcitek"],
  BioHorizons: ["Tapered Internal", "Tapered Tissue Level", "Laser-Lok 3.0"],
  Osstem: ["TS III SA", "TS IV SA", "MS", "SS III", "US III"],
  Neodent: ["Helix GM", "Titamax", "Grand Morse", "Drive CM", "Facility"],
  MIS: ["C1", "V3", "Seven", "M4", "Lance", "UNO"],
  "3i (Biomet)": ["Osseotite", "NanoTite", "T3", "Full Osseotite", "Certain"],
  "Megagen": ["AnyRidge", "AnyOne", "BlueDiamond", "EZ Plus"],
  "Hiossen": ["ET III", "ET III SA", "MS"],
  "SIC Invent": ["SICmax", "SICace", "SICtapered"],
  "Thommen": ["SPI Element", "SPI Contact", "SPI Mono"],
  "Camlog": ["Screw-Line", "Conelog", "Progressive-Line", "iSy"],
  "Keystone": ["Genesis", "Prima", "PrimaConnex"],
  "Southern Implants": ["MAX", "MSc", "Co-Axis"],
  "Lifecore": ["Restore", "Stage 1"],
  "Steri-Oss": ["HL-Series", "Replace"],
  "Core-Vent": ["Bio-Vent", "Screw-Vent"],
  "IMZ": ["IMZ TwinPlus", "IMZ Original"],
  Other: ["Other (manual entry)"],
};

const SURFACES = ["SLA", "SLActive", "SLA + Roxolid", "TiUnite", "TiUltra", "OsseoSpeed", "Osseotite", "RBM", "Laser-Lok", "HA", "Dual Acid Etched", "TPS", "Sandblasted", "Acid Etched", "Anodized", "Machined/Turned", "Zirconia", "Other"];
const CONNECTIONS = ["Internal Hex", "External Hex", "Morse Taper", "Conical (Morse)", "Conical+Hex", "Internal Octagon", "Internal Tri-Lobe", "Tri-Channel", "Tube-in-Tube", "Spline", "Cam-Log", "Multi-Unit", "One-piece (no connection)", "Platform Switch", "Other"];

const LENGTHS = [5, 6, 7, 8, 8.5, 9, 10, 11, 11.5, 12, 13, 14, 15, 16, 18];

const GALLUCCI_EVIDENCE = {
  "Type 1A": { color: "#F0AD4E", bg: "#FFF8E1", label: "Documented", desc: "Immediate placement + Immediate loading" },
  "Type 1B": { color: "#F0AD4E", bg: "#FFF8E1", label: "Documented", desc: "Immediate placement + Early loading" },
  "Type 1C": { color: "#00A67E", bg: "#E6F9F1", label: "Validated", desc: "Immediate placement + Conventional loading" },
  "Type 2A": { color: "#00A67E", bg: "#E6F9F1", label: "Validated", desc: "Early placement + Immediate loading" },
  "Type 2B": { color: "#F0AD4E", bg: "#FFF8E1", label: "Documented", desc: "Early placement + Early loading" },
  "Type 2C": { color: "#00A67E", bg: "#E6F9F1", label: "Validated", desc: "Early placement + Conventional loading" },
  "Type 3A": { color: "#00A67E", bg: "#E6F9F1", label: "Validated", desc: "Early placement (bone) + Immediate loading" },
  "Type 3B": { color: "#F0AD4E", bg: "#FFF8E1", label: "Documented", desc: "Early placement (bone) + Early loading" },
  "Type 3C": { color: "#00A67E", bg: "#E6F9F1", label: "Validated", desc: "Early placement (bone) + Conventional loading" },
  "Type 4A": { color: "#00A67E", bg: "#E6F9F1", label: "Validated", desc: "Late placement + Immediate loading" },
  "Type 4B": { color: "#00A67E", bg: "#E6F9F1", label: "Validated", desc: "Late placement + Early loading" },
  "Type 4C": { color: "#00A67E", bg: "#E6F9F1", label: "Validated (gold standard)", desc: "Late placement + Conventional loading" },
};

const SOFT_GRAFT_TYPES = ["CTG (Autogenous)", "FGG (Autogenous)", "Collagen Matrix", "ADM", "Tunnel + CTG", "Other"];
const SOFT_GRAFT_PRODUCTS = {
  "CTG (Autogenous)": ["Palatal CTG", "Tuberosity CTG", "Other"],
  "FGG (Autogenous)": ["Palatal FGG", "Other"],
  "Collagen Matrix": ["Geistlich Fibro-Gide", "Geistlich Mucograft", "NovaMatrix", "mucoderm (botiss)", "Other"],
  ADM: ["AlloDerm", "DermaCell", "Mucoderm", "Other"],
  "Tunnel + CTG": ["Tunnel + CTG"],
  Other: ["Other (specify in notes)"],
};

const BONE_GRAFT_TYPES = ["Xenograft", "Allograft", "Autograft", "Alloplast", "GBR (Membrane + Graft)", "GBR (Membrane only)", "Other"];
const BONE_GRAFT_PRODUCTS = {
  Xenograft: ["Bio-Oss (Geistlich)", "Bio-Oss Collagen", "cerabone (botiss)", "cerabone plus (botiss)", "creos xenogain (Nobel)", "MinerOss X (BioHorizons)", "MinerOss XP", "Zimmer Puros Cortical", "Other"],
  Allograft: ["FDBA (Freeze-Dried)", "DFDBA (Demineralized)", "Puros Allograft (Zimvie)", "Raptos (Citagenix)", "Other"],
  Autograft: ["Chin block", "Ramus block", "Tuberosity", "Particulate (bone scraper)", "Other"],
  Alloplast: ["Nanobone", "Straumann BoneCeramic", "HA Synthetic", "TCP (β-tricalcium phosphate)", "Biphasic HA/TCP", "Other"],
  "GBR (Membrane + Graft)": ["Bio-Gide + Bio-Oss", "creos syntoprotect + xenogain", "Cytoplast Ti-250 + graft", "Jason membrane + graft", "Other"],
  "GBR (Membrane only)": ["Bio-Gide (Geistlich)", "creos syntoprotect (Nobel)", "Cytoplast Ti-250", "Cytoplast d-PTFE", "Jason membrane (botiss)", "Ti Mesh", "Other"],
  Other: ["Other (specify in notes)"],
};

// === M1: ODONTOGRAM ===
function M1({ imp, setImp, pat, setPat, pSearch, setPSearch, showPL, setShowPL, loadPat, newPat }) {
  const [sel, setSel] = useState(null);
  const [f, setF] = useState({
    brand: "", system: "", diameter: "", length: "", surface: "SLA", connection: "Internal Hex", date: "",
    placementTiming: "", loadingTiming: "", gallucci: "",
    prosthType: "", retention: "", abutmentType: "", abutmentMat: "",
    softGraft: "", softGraftType: "", softGraftProduct: "",
    boneGraft: "", boneGraftType: "", boneGraftProduct: "",
  });
  const [customBrand, setCustomBrand] = useState(false);
  const [editing, setEditing] = useState(false);

  const resetForm = () => {
    setF({
      brand: "", system: "", diameter: "", length: "", surface: "SLA", connection: "Internal Hex", date: "",
      placementTiming: "", loadingTiming: "", gallucci: "",
      prosthType: "", retention: "", abutmentType: "", abutmentMat: "",
      softGraft: "", softGraftType: "", softGraftProduct: "",
      boneGraft: "", boneGraftType: "", boneGraftProduct: "",
    });
    setCustomBrand(false);
  };

  const add = () => {
    if (!sel) return;
    setImp((p) => ({ ...p, [sel]: { ...f, pos: sel } }));
    if (!editing) setSel(null);
    setEditing(false);
    resetForm();
  };

  const pUp = (k, v) => setPat((p) => ({ ...p, [k]: v }));

  const inputStyle = { width: "100%", padding: "6px 8px", borderRadius: 5, border: `1px solid ${C.b}`, fontSize: 12, boxSizing: "border-box", background: "#FFF" };
  const labelStyle = { fontSize: 12, fontWeight: 700, color: C.tm, marginBottom: 1, display: "block" };

  return (
    <div>
      {/* Patient Search Bar */}
      <div className="no-print" style={{ display: "flex", gap: 4, marginBottom: 10 }}>
        <input value={pSearch} onChange={(e) => setPSearch(e.target.value)} onFocus={() => { loadPat(); setShowPL(true); }}
          placeholder={"\u{1F50D} Search patient..."}
          style={{ width: 200, padding: "5px 10px", borderRadius: 6, border: `1px solid ${C.b}`, fontSize: 12, background: "#FFF" }} />
        <button onClick={() => { loadPat(); setShowPL((p) => !p); }}
          style={{ padding: "4px 10px", borderRadius: 6, border: `1px solid ${C.b}`, background: "#F8FAFB", color: C.p, fontWeight: 700, fontSize: 12, cursor: "pointer" }}>
          {"\u{1F4CB}"}
        </button>
        <button onClick={newPat}
          style={{ padding: "4px 10px", borderRadius: 6, border: "none", background: C.a, color: "#FFF", fontWeight: 700, fontSize: 12, cursor: "pointer" }}>
          + New
        </button>
      </div>

      {/* Patient Identification Section */}
      <div style={{ background: "#FFF", borderRadius: 8, padding: 12, marginBottom: 12, border: `1px solid ${C.b}` }}>
        <div style={{ fontSize: 12, fontWeight: 800, color: C.hd, marginBottom: 8, letterSpacing: 1, textTransform: "uppercase", display: "flex", alignItems: "center", gap: 4 }}>
          <span style={{ fontSize: 12 }}>{"\u{1F4CB}"}</span> Patient Identification
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "auto auto auto auto", gap: 8, marginBottom: 8 }}>
          <div>
            <label style={labelStyle}>Patient ID</label>
            <input value={pat.id} onChange={(e) => pUp("id", e.target.value)} placeholder="ID"
              style={{ ...inputStyle, width: 80, background: "#FFF5F5", borderColor: "#F5C6CB" }} />
          </div>
          <div>
            <label style={labelStyle}>Date</label>
            <input type="date" value={pat.date} onChange={(e) => pUp("date", e.target.value)} style={{ ...inputStyle, width: 115 }} />
          </div>
          <div>
            <label style={labelStyle}>Exam Type</label>
            <select value={pat.examType} onChange={(e) => pUp("examType", e.target.value)} style={{ ...inputStyle, width: 110 }}>
              <option value="">Select...</option>
              {["Initial", "Follow-up", "SPT", "Emergency", "Re-evaluation", "Research"].map((s) => <option key={s}>{s}</option>)}
            </select>
          </div>
          <div>
            <label style={labelStyle}>Clinician</label>
            <input value={pat.clinician} onChange={(e) => pUp("clinician", e.target.value)} placeholder="Dr." style={{ ...inputStyle, width: 120 }} />
          </div>
        </div>
        <div className="resp-grid-3" style={{ display: "grid", gridTemplateColumns: "1fr 1fr auto", gap: 8, marginBottom: 8 }}>
          <div>
            <label style={labelStyle}>Last Name</label>
            <input value={pat.lastName} onChange={(e) => pUp("lastName", e.target.value)} placeholder=""
              style={{ ...inputStyle, background: "#FFF5F5", borderColor: "#F5C6CB" }} />
          </div>
          <div>
            <label style={labelStyle}>First Name</label>
            <input value={pat.firstName} onChange={(e) => pUp("firstName", e.target.value)} placeholder=""
              style={{ ...inputStyle, background: "#FFFBEA", borderColor: "#F5E6A3" }} />
          </div>
          <div>
            <label style={labelStyle}>DOB</label>
            <input type="date" value={pat.dob} onChange={(e) => pUp("dob", e.target.value)} style={{ ...inputStyle, width: 115 }} />
          </div>
        </div>
      </div>

      {/* Odontogram */}
      <div style={{ background: "#F1F5F9", borderRadius: 8, padding: 12, marginBottom: 10 }}>
        <div style={{ fontSize: 12, fontWeight: 700, color: C.tm, marginBottom: 4, letterSpacing: 1 }}>MAXILLA</div>
        <div style={{ display: "flex", gap: 2, justifyContent: "center", flexWrap: "wrap" }}>
          {TU.map((n) => <Tooth key={n} n={n} imp={imp} sel={sel} setSel={setSel} />)}
        </div>
        <div style={{ borderTop: `2px dashed ${C.b}`, margin: "8px 0" }} />
        <div style={{ display: "flex", gap: 2, justifyContent: "center", flexWrap: "wrap" }}>
          {TL.map((n) => <Tooth key={n} n={n} imp={imp} sel={sel} setSel={setSel} />)}
        </div>
        <div style={{ fontSize: 12, fontWeight: 700, color: C.tm, marginTop: 4, letterSpacing: 1 }}>MANDIBLE</div>
      </div>

      {(sel && !imp[sel]) || editing ? (
        <div style={{ background: editing ? "#F1F5F9" : C.pL, borderRadius: 8, padding: 12 }}>
          <div style={{ fontWeight: 700, marginBottom: 8, color: editing ? C.hd : C.p, fontSize: 12 }}>{editing ? "\u270E Edit" : "Register"} Implant — #{sel}</div>
          <div className="resp-grid-2" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
            {/* Brand */}
            <div>
              <label style={{ fontSize: 12, fontWeight: 600, color: C.tm }}>Brand</label>
              <select
                value={Object.keys(SYSTEMS).includes(f.brand) ? f.brand : f.brand ? "Other" : ""}
                onChange={(e) => {
                  if (e.target.value === "Other") { setF((p) => ({ ...p, brand: "", system: "" })); setCustomBrand(true); }
                  else { setF((p) => ({ ...p, brand: e.target.value, system: "" })); setCustomBrand(false); }
                }}
                style={{ width: "100%", padding: "5px 7px", borderRadius: 5, border: `1px solid ${C.b}`, fontSize: 12, display: customBrand ? "none" : "block" }}>
                <option value="">Select brand...</option>
                {Object.keys(SYSTEMS).map((b) => <option key={b} value={b}>{b}</option>)}
                <option value="Other">Other (type manually)</option>
              </select>
              {customBrand && (
                <div style={{ display: "flex", gap: 3 }}>
                  <input value={f.brand} onChange={(e) => setF((p) => ({ ...p, brand: e.target.value }))} placeholder="Type brand name..."
                    style={{ flex: 1, padding: "5px 7px", borderRadius: 5, border: `1px solid ${C.b}`, fontSize: 12, boxSizing: "border-box" }} />
                  <button onClick={() => setCustomBrand(false)} style={{ padding: "3px 8px", borderRadius: 5, border: `1px solid ${C.b}`, background: "#F1F5F9", cursor: "pointer", fontSize: 12, color: C.tm }}>{"\u2190"}</button>
                </div>
              )}
            </div>
            {/* System */}
            <div>
              <label style={{ fontSize: 12, fontWeight: 600, color: C.tm }}>System / Line</label>
              {f.brand && SYSTEMS[f.brand] ? (
                <select value={f.system} onChange={(e) => setF((p) => ({ ...p, system: e.target.value }))}
                  style={{ width: "100%", padding: "5px 7px", borderRadius: 5, border: `1px solid ${C.b}`, fontSize: 12 }}>
                  <option value="">Select system...</option>
                  {SYSTEMS[f.brand].map((s) => <option key={s} value={s}>{s}</option>)}
                  <option value="__other">Other (type manually)</option>
                </select>
              ) : (
                <input value={f.system} onChange={(e) => setF((p) => ({ ...p, system: e.target.value }))} placeholder={f.brand ? "Type system..." : "Select brand first"}
                  disabled={!f.brand}
                  style={{ width: "100%", padding: "5px 7px", borderRadius: 5, border: `1px solid ${C.b}`, fontSize: 12, boxSizing: "border-box", background: f.brand ? "#FFF" : "#F1F5F9" }} />
              )}
              {f.system === "__other" && (
                <input onChange={(e) => setF((p) => ({ ...p, system: e.target.value }))} placeholder="Type system name..."
                  style={{ width: "100%", padding: "5px 7px", borderRadius: 5, border: `1px solid ${C.b}`, fontSize: 12, boxSizing: "border-box", marginTop: 3 }} />
              )}
            </div>
            {[{ k: "diameter", l: "Diameter mm", ph: "4.1" }].map((x) => (
              <div key={x.k}>
                <label style={{ fontSize: 12, fontWeight: 600, color: C.tm }}>{x.l}</label>
                <input value={f[x.k]} onChange={(e) => setF((p) => ({ ...p, [x.k]: e.target.value }))} placeholder={x.ph}
                  style={{ width: "100%", padding: "5px 7px", borderRadius: 5, border: `1px solid ${C.b}`, fontSize: 12, boxSizing: "border-box" }} />
              </div>
            ))}
            <div>
              <label style={{ fontSize: 12, fontWeight: 600, color: C.tm }}>Length mm</label>
              <select value={f.length} onChange={(e) => setF((p) => ({ ...p, length: e.target.value }))}
                style={{ width: "100%", padding: "5px 7px", borderRadius: 5, border: `1px solid ${C.b}`, fontSize: 12 }}>
                <option value="">Select...</option>
                {LENGTHS.map((v) => <option key={v} value={v}>{v}</option>)}
                <option value="__other">Other</option>
              </select>
              {f.length === "__other" && (
                <input onChange={(e) => setF((p) => ({ ...p, length: e.target.value }))} placeholder="Type length..."
                  style={{ width: "100%", padding: "5px 7px", borderRadius: 5, border: `1px solid ${C.b}`, fontSize: 12, boxSizing: "border-box", marginTop: 3 }} />
              )}
            </div>
            <div>
              <label style={{ fontSize: 12, fontWeight: 600, color: C.tm }}>Placement Date</label>
              <input type="date" value={f.date} onChange={(e) => setF((p) => ({ ...p, date: e.target.value }))}
                style={{ width: "100%", padding: "5px 7px", borderRadius: 5, border: `1px solid ${C.b}`, fontSize: 12, boxSizing: "border-box" }} />
            </div>
            <div>
              <label style={{ fontSize: 12, fontWeight: 600, color: C.tm }}>Surface</label>
              <select value={f.surface} onChange={(e) => setF((p) => ({ ...p, surface: e.target.value }))}
                style={{ width: "100%", padding: "5px 7px", borderRadius: 5, border: `1px solid ${C.b}`, fontSize: 12 }}>
                {SURFACES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </div>
            <div>
              <label style={{ fontSize: 12, fontWeight: 600, color: C.tm }}>Connection</label>
              <select value={f.connection} onChange={(e) => setF((p) => ({ ...p, connection: e.target.value }))}
                style={{ width: "100%", padding: "5px 7px", borderRadius: 5, border: `1px solid ${C.b}`, fontSize: 12 }}>
                {CONNECTIONS.map((s) => <option key={s}>{s}</option>)}
              </select>
            </div>
          </div>

          {/* PLACEMENT & LOADING TIMING — Gallucci 2018 */}
          <div style={{ marginTop: 10, padding: 8, background: "#F0F7FF", borderRadius: 6, border: `1px solid ${C.pL}` }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: C.p, marginBottom: 6 }}>PLACEMENT & LOADING — Gallucci et al. 2018</div>
            <div className="resp-grid-2" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: C.tm }}>Placement Timing</label>
                <select value={f.placementTiming} onChange={(e) => {
                  const pt = e.target.value; const lt = f.loadingTiming;
                  const gc = pt && lt ? `${pt}${lt}` : "";
                  setF((p) => ({ ...p, placementTiming: pt, gallucci: gc }));
                }}
                  style={{ width: "100%", padding: "5px 7px", borderRadius: 5, border: `1px solid ${C.b}`, fontSize: 12 }}>
                  <option value="">Select...</option>
                  <option value="Type 1">Type 1 — Immediate (day of extraction)</option>
                  <option value="Type 2">Type 2 — Early (4-8 wks, soft tissue healing)</option>
                  <option value="Type 3">Type 3 — Early (12-16 wks, partial bone healing)</option>
                  <option value="Type 4">Type 4 — Late (≥6 months, complete healing)</option>
                </select>
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: C.tm }}>Loading Protocol</label>
                <select value={f.loadingTiming} onChange={(e) => {
                  const lt = e.target.value; const pt = f.placementTiming;
                  const gc = pt && lt ? `${pt}${lt}` : "";
                  setF((p) => ({ ...p, loadingTiming: lt, gallucci: gc }));
                }}
                  style={{ width: "100%", padding: "5px 7px", borderRadius: 5, border: `1px solid ${C.b}`, fontSize: 12 }}>
                  <option value="">Select...</option>
                  <option value="A">A — Immediate (≤1 week)</option>
                  <option value="B">B — Early (1 week–2 months)</option>
                  <option value="C">C — Conventional (≥2 months)</option>
                </select>
              </div>
            </div>
            {f.placementTiming && f.loadingTiming && (() => {
              const key = f.placementTiming + f.loadingTiming;
              const gc = f.gallucci || key;
              const ev = GALLUCCI_EVIDENCE[gc] || { color: "#999", bg: "#F1F5F9", label: "Unknown", desc: "" };
              return (
                <div style={{ marginTop: 6, padding: "6px 10px", borderRadius: 6, fontSize: 12, fontWeight: 700, textAlign: "center", background: ev.bg, color: ev.color, border: `2px solid ${ev.color}` }}>
                  <div style={{ fontSize: 14, fontWeight: 800 }}>{gc}</div>
                  <div style={{ fontSize: 11, fontWeight: 600, marginTop: 2 }}>{ev.desc}</div>
                  <div style={{ fontSize: 10, marginTop: 3, padding: "2px 8px", borderRadius: 10, display: "inline-block", background: ev.color, color: "#FFF" }}>{ev.label}</div>
                </div>
              );
            })()}
          </div>

          {/* PROSTHESIS */}
          <div style={{ marginTop: 10, padding: 8, background: "#F8F5FF", borderRadius: 6, border: "1px solid #E8E0F5" }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: "#6B4FA0", marginBottom: 6 }}>PROSTHESIS</div>
            <div className="resp-grid-2" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: C.tm }}>Type</label>
                <select value={f.prosthType} onChange={(e) => setF((p) => ({ ...p, prosthType: e.target.value }))}
                  style={{ width: "100%", padding: "5px 7px", borderRadius: 5, border: `1px solid ${C.b}`, fontSize: 12 }}>
                  <option value="">Select...</option>
                  {["Single Crown", "Fixed Partial (Bridge)", "Full-Arch Fixed", "Removable (Overdenture)"].map((s) => <option key={s}>{s}</option>)}
                </select>
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: C.tm }}>Retention</label>
                <select value={f.retention} onChange={(e) => setF((p) => ({ ...p, retention: e.target.value }))}
                  style={{ width: "100%", padding: "5px 7px", borderRadius: 5, border: `1px solid ${C.b}`, fontSize: 12 }}>
                  <option value="">Select...</option>
                  {["Screw-retained", "Cement-retained", "Locator", "Bar", "Ball attachment"].map((s) => <option key={s}>{s}</option>)}
                </select>
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: C.tm }}>Abutment Type</label>
                <select value={f.abutmentType} onChange={(e) => setF((p) => ({ ...p, abutmentType: e.target.value }))}
                  style={{ width: "100%", padding: "5px 7px", borderRadius: 5, border: `1px solid ${C.b}`, fontSize: 12 }}>
                  <option value="">Select...</option>
                  {["Stock", "Custom CAD/CAM", "Angulated", "Multi-unit", "Ti-Base"].map((s) => <option key={s}>{s}</option>)}
                </select>
              </div>
              <div style={{ gridColumn: "1 / -1" }}>
                <label style={{ fontSize: 12, fontWeight: 600, color: C.tm }}>Abutment Material</label>
                <select value={f.abutmentMat} onChange={(e) => setF((p) => ({ ...p, abutmentMat: e.target.value }))}
                  style={{ width: "100%", padding: "5px 7px", borderRadius: 5, border: `1px solid ${C.b}`, fontSize: 12 }}>
                  <option value="">Select...</option>
                  {["Titanium", "Zirconia", "PEEK", "Gold", "Hybrid (Ti-base + Zirconia)"].map((s) => <option key={s}>{s}</option>)}
                </select>
              </div>
            </div>
          </div>

          {/* SOFT TISSUE GRAFT */}
          <div style={{ marginTop: 10, padding: 8, background: "#FFF5F5", borderRadius: 6, border: "1px solid #F5E0E0" }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: "#A04040", marginBottom: 6 }}>SOFT TISSUE GRAFT</div>
            <div className="resp-grid-2" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: C.tm }}>Graft Used?</label>
                <select value={f.softGraft} onChange={(e) => setF((p) => ({ ...p, softGraft: e.target.value, softGraftType: e.target.value === "No" ? "" : p.softGraftType, softGraftProduct: e.target.value === "No" ? "" : p.softGraftProduct }))}
                  style={{ width: "100%", padding: "5px 7px", borderRadius: 5, border: `1px solid ${C.b}`, fontSize: 12 }}>
                  <option value="">Select...</option>
                  {["Yes", "No"].map((s) => <option key={s}>{s}</option>)}
                </select>
              </div>
              {f.softGraft === "Yes" && (
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, color: C.tm }}>Type</label>
                  <select value={f.softGraftType} onChange={(e) => setF((p) => ({ ...p, softGraftType: e.target.value, softGraftProduct: "" }))}
                    style={{ width: "100%", padding: "5px 7px", borderRadius: 5, border: `1px solid ${C.b}`, fontSize: 12 }}>
                    <option value="">Select...</option>
                    {SOFT_GRAFT_TYPES.map((s) => <option key={s}>{s}</option>)}
                  </select>
                </div>
              )}
            </div>
            {f.softGraftType && f.softGraft === "Yes" && (
              <div style={{ marginTop: 6 }}>
                <label style={{ fontSize: 12, fontWeight: 600, color: C.tm }}>Product / Material</label>
                <select value={f.softGraftProduct} onChange={(e) => setF((p) => ({ ...p, softGraftProduct: e.target.value }))}
                  style={{ width: "100%", padding: "5px 7px", borderRadius: 5, border: `1px solid ${C.b}`, fontSize: 12 }}>
                  <option value="">Select product...</option>
                  {(SOFT_GRAFT_PRODUCTS[f.softGraftType] || ["Other"]).map((s) => <option key={s}>{s}</option>)}
                </select>
              </div>
            )}
          </div>

          {/* BONE GRAFT */}
          <div style={{ marginTop: 10, padding: 8, background: "#FFFFF0", borderRadius: 6, border: "1px solid #F0E8C0" }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: "#8A7A20", marginBottom: 6 }}>BONE GRAFT</div>
            <div className="resp-grid-2" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: C.tm }}>Graft Used?</label>
                <select value={f.boneGraft} onChange={(e) => setF((p) => ({ ...p, boneGraft: e.target.value, boneGraftType: e.target.value === "No" ? "" : p.boneGraftType, boneGraftProduct: e.target.value === "No" ? "" : p.boneGraftProduct }))}
                  style={{ width: "100%", padding: "5px 7px", borderRadius: 5, border: `1px solid ${C.b}`, fontSize: 12 }}>
                  <option value="">Select...</option>
                  {["Yes", "No"].map((s) => <option key={s}>{s}</option>)}
                </select>
              </div>
              {f.boneGraft === "Yes" && (
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, color: C.tm }}>Type</label>
                  <select value={f.boneGraftType} onChange={(e) => setF((p) => ({ ...p, boneGraftType: e.target.value, boneGraftProduct: "" }))}
                    style={{ width: "100%", padding: "5px 7px", borderRadius: 5, border: `1px solid ${C.b}`, fontSize: 12 }}>
                    <option value="">Select...</option>
                    {BONE_GRAFT_TYPES.map((s) => <option key={s}>{s}</option>)}
                  </select>
                </div>
              )}
            </div>
            {f.boneGraftType && f.boneGraft === "Yes" && (
              <div style={{ marginTop: 6 }}>
                <label style={{ fontSize: 12, fontWeight: 600, color: C.tm }}>Product / Material</label>
                <select value={f.boneGraftProduct} onChange={(e) => setF((p) => ({ ...p, boneGraftProduct: e.target.value }))}
                  style={{ width: "100%", padding: "5px 7px", borderRadius: 5, border: `1px solid ${C.b}`, fontSize: 12 }}>
                  <option value="">Select product...</option>
                  {(BONE_GRAFT_PRODUCTS[f.boneGraftType] || ["Other"]).map((s) => <option key={s}>{s}</option>)}
                </select>
              </div>
            )}
          </div>

          <button onClick={add} style={{ marginTop: 10, padding: "7px 20px", background: C.a, color: "#FFF", border: "none", borderRadius: 6, fontWeight: 700, cursor: "pointer", fontSize: 12 }}>
            {editing ? "\u2713 Update" : "\u2713 Register"}
          </button>
          {(sel || editing) && (
            <button onClick={() => { setSel(null); setEditing(false); resetForm(); }}
              style={{ marginTop: 10, marginLeft: 6, padding: "7px 16px", background: "#F1F5F9", color: C.tm, border: `1px solid ${C.b}`, borderRadius: 6, fontWeight: 600, cursor: "pointer", fontSize: 12 }}>
              Cancel
            </button>
          )}
        </div>
      ) : null}

      {sel && imp[sel] && !editing && (
        <div style={{ background: C.aL, borderRadius: 8, padding: 12 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
            <div style={{ fontWeight: 700, color: C.a, fontSize: 12 }}>Implant #{sel}</div>
            <div style={{ display: "flex", gap: 4 }}>
              <button onClick={() => {
                const data = imp[sel];
                setF({
                  brand: data.brand || "", system: data.system || "", diameter: data.diameter || "", length: data.length || "",
                  surface: data.surface || "SLA", connection: data.connection || "Internal Hex", date: data.date || "",
                  placementTiming: data.placementTiming || "", loadingTiming: data.loadingTiming || "", gallucci: data.gallucci || "",
                  prosthType: data.prosthType || "", retention: data.retention || "",
                  abutmentType: data.abutmentType || "", abutmentMat: data.abutmentMat || "",
                  softGraft: data.softGraft || "", softGraftType: data.softGraftType || "", softGraftProduct: data.softGraftProduct || "",
                  boneGraft: data.boneGraft || "", boneGraftType: data.boneGraftType || "", boneGraftProduct: data.boneGraftProduct || "",
                });
                setEditing(true);
              }} style={{ padding: "3px 10px", borderRadius: 5, border: `1px solid ${C.p}`, background: "#FFF", color: C.p, fontWeight: 700, fontSize: 12, cursor: "pointer" }}>
                {"\u270E"} Edit
              </button>
              <button onClick={() => {
                if (confirm(`Delete implant #${sel}?`)) {
                  setImp((p) => { const n = { ...p }; delete n[sel]; return n; });
                  setSel(null);
                }
              }} style={{ padding: "3px 10px", borderRadius: 5, border: `1px solid ${C.d}`, background: C.dL, color: C.d, fontWeight: 700, fontSize: 12, cursor: "pointer" }}>
                {"\u2716"} Delete
              </button>
              <button onClick={() => setSel(null)} style={{ padding: "3px 10px", borderRadius: 5, border: `1px solid ${C.b}`, background: "#F1F5F9", color: C.tm, fontWeight: 700, fontSize: 12, cursor: "pointer" }}>
                {"\u2715"} Close
              </button>
            </div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 2 }}>
            {Object.entries(imp[sel]).filter(([k]) => k !== "pos" && imp[sel][k]).map(([k, v]) => (
              <div key={k} style={{ fontSize: 12, padding: "1px 0" }}><span style={{ color: C.tm, fontWeight: 600, fontSize: 12 }}>{k}: </span><span style={{ fontWeight: 600 }}>{v}</span></div>
            ))}
          </div>
        </div>
      )}

      <div style={{ marginTop: 8, fontSize: 12, color: C.tm }}>
        <Bdg color={C.a} bg={C.aL}>{Object.keys(imp).length} implant(s)</Bdg>
      </div>
    </div>
  );
}

// === M2: CLINICAL PARAMETERS ===
function M2({ imp, pb, setPb }) {
  const ks = Object.keys(imp);
  const [sel, setSel] = useState(ks[0] || null);

  const gd = (pos) => pb[pos] || { pd: ["", "", "", "", "", ""], bop: [false, false, false, false, false, false], sop: [false, false, false, false, false, false], mr: ["", "", "", "", "", ""], blM: "", blD: "", kmw: "", mt: "", sth: "", pbt: "" };

  const ua = (pos, field, i, v) => setPb((p) => {
    const c = p[pos] || gd(pos);
    const a = [...c[field]];
    a[i] = v;
    return { ...p, [pos]: { ...c, [field]: a } };
  });

  const up = (pos, field, v) => setPb((p) => {
    const c = p[pos] || gd(pos);
    return { ...p, [pos]: { ...c, [field]: v } };
  });

  if (!ks.length) return <Alrt>Register implants in Module 1 first.</Alrt>;

  const d = gd(sel);
  const pdMax = Math.max(...d.pd.map((v) => parseInt(v) || 0));
  const hasBop = d.bop.some((v) => v);
  const hasSop = d.sop.some((v) => v);
  const blMax = Math.max(parseFloat(d.blM) || 0, parseFloat(d.blD) || 0);

  let dx = null;
  if (d.pd.some((v) => v)) {
    if (hasBop && pdMax >= 6 && blMax >= 3) {
      dx = { level: "PERI-IMPLANTITIS", color: C.d, bg: C.dL, icon: "\u{1F6A8}", desc: "BoP+ / PD\u22656mm / BL\u22653mm — Immediate intervention required" };
    } else if (hasBop || hasSop) {
      dx = { level: "PERI-IMPLANT MUCOSITIS", color: "#D4850A", bg: "#FFF8E1", icon: "\u26A0\uFE0F", desc: "BoP+ without progressive bone loss — Non-surgical treatment indicated" };
    } else {
      dx = { level: "PERI-IMPLANT HEALTH", color: C.a, bg: C.aL, icon: "\u2705", desc: "No BoP, no suppuration — Continue SPT" };
    }
  }

  return (
    <div>
      <div style={{ fontSize: 13, fontWeight: 800, color: C.hd, marginBottom: 8 }}>{"\u{1F4CA}"} Clinical Peri-implant Parameters</div>
      <div style={{ display: "flex", gap: 3, marginBottom: 10, flexWrap: "wrap" }}>
        {ks.map((k) => (
          <button key={k} onClick={() => setSel(k)}
            style={{ padding: "3px 10px", borderRadius: 14, border: `2px solid ${sel === k ? C.p : C.b}`, background: sel === k ? C.p : "#FFF", color: sel === k ? "#FFF" : C.t, fontWeight: 700, fontSize: 12, cursor: "pointer" }}>
            #{k}
          </button>
        ))}
      </div>

      <div style={{ fontSize: 12, fontWeight: 700, color: C.p, marginBottom: 4, borderBottom: `1px solid ${C.b}`, paddingBottom: 2 }}>PROBING & INFLAMMATORY SIGNS — BASELINE</div>
      <div style={{ overflowX: "auto", marginBottom: 10 }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
          <thead>
            <tr style={{ background: C.hd, color: "#FFF" }}>
              <th style={{ padding: "4px 5px", textAlign: "left", fontSize: 12 }}>Parameter</th>
              {SITES.map((s) => <th key={s} style={{ padding: "4px 2px", textAlign: "center", fontSize: 12, minWidth: 36 }}>{s}</th>)}
            </tr>
          </thead>
          <tbody>
            <tr>
              <td style={{ padding: "3px 5px", fontWeight: 600, background: "#F8FAFB", fontSize: 12 }}>Probing Depth — PD (mm)</td>
              {SITES.map((_, i) => (
                <td key={i} style={{ padding: 1, textAlign: "center" }}>
                  <select value={d.pd[i]} onChange={(e) => ua(sel, "pd", i, e.target.value)}
                    style={{ width: 38, padding: "3px 0", textAlign: "center", borderRadius: 3, fontSize: 13, fontWeight: 700, border: `1px solid ${parseInt(d.pd[i]) >= 6 ? C.d : C.b}`, background: parseInt(d.pd[i]) >= 6 ? C.dL : "#FFF", color: parseInt(d.pd[i]) >= 6 ? C.d : C.t }}>
                    <option value="">—</option>
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => <option key={v} value={v}>{v}</option>)}
                  </select>
                </td>
              ))}
            </tr>
            <tr>
              <td style={{ padding: "3px 5px", fontWeight: 600, background: "#F8FAFB", fontSize: 12 }}>Bleeding on Probing — BoP</td>
              {SITES.map((_, i) => (
                <td key={i} style={{ padding: 1, textAlign: "center" }}>
                  <div onClick={() => ua(sel, "bop", i, !d.bop[i])}
                    style={{ width: 24, height: 24, borderRadius: "50%", margin: "0 auto", cursor: "pointer", background: d.bop[i] ? C.d : "#F1F5F9", border: `2px solid ${d.bop[i] ? C.d : C.b}`, display: "flex", alignItems: "center", justifyContent: "center", color: d.bop[i] ? "#FFF" : C.tm, fontSize: 12, fontWeight: 700 }}>
                    {d.bop[i] ? "+" : "\u2212"}
                  </div>
                </td>
              ))}
            </tr>
            <tr>
              <td style={{ padding: "3px 5px", fontWeight: 600, background: "#F8FAFB", fontSize: 12 }}>Suppuration on Probing — SoP</td>
              {SITES.map((_, i) => (
                <td key={i} style={{ padding: 1, textAlign: "center" }}>
                  <div onClick={() => ua(sel, "sop", i, !d.sop[i])}
                    style={{ width: 24, height: 24, borderRadius: "50%", margin: "0 auto", cursor: "pointer", background: d.sop[i] ? C.w : "#F1F5F9", border: `2px solid ${d.sop[i] ? C.w : C.b}`, display: "flex", alignItems: "center", justifyContent: "center", color: d.sop[i] ? "#FFF" : C.tm, fontSize: 12, fontWeight: 700 }}>
                    {d.sop[i] ? "+" : "\u2212"}
                  </div>
                </td>
              ))}
            </tr>
            <tr>
              <td style={{ padding: "3px 5px", fontWeight: 600, background: "#F8FAFB", fontSize: 12 }}>Mucosal Recession — MR (mm)</td>
              {SITES.map((_, i) => (
                <td key={i} style={{ padding: 1, textAlign: "center" }}>
                  <select value={d.mr[i]} onChange={(e) => ua(sel, "mr", i, e.target.value)}
                    style={{ width: 38, padding: "3px 0", textAlign: "center", borderRadius: 3, fontSize: 13, fontWeight: 700, border: `1px solid ${C.b}`, color: parseInt(d.mr[i]) > 0 ? C.d : C.t }}>
                    <option value="">—</option>
                    {[-3, -2, -1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => <option key={v} value={v}>{v > 0 ? "+" + v : v}</option>)}
                  </select>
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>

      <div style={{ fontSize: 12, fontWeight: 700, color: C.p, marginBottom: 4, marginTop: 12, borderBottom: `1px solid ${C.b}`, paddingBottom: 2 }}>PERI-IMPLANT BONE LOSS (PBL) — BASELINE</div>
      <div style={{ display: "flex", gap: 8, marginBottom: 12, alignItems: "end" }}>
        <div>
          <label style={{ fontSize: 11, fontWeight: 700, color: "#8B4513" }}>Mesial (mm)</label>
          <select value={d.blM || ""} onChange={(e) => up(sel, "blM", e.target.value)}
            style={{ width: 70, padding: "5px 4px", borderRadius: 5, border: `1.5px solid ${parseFloat(d.blM) >= 3 ? C.d : C.b}`, fontSize: 14, fontWeight: 700, background: parseFloat(d.blM) >= 3 ? C.dL : "#FFF", color: parseFloat(d.blM) >= 3 ? C.d : C.t }}>
            <option value="">—</option>
            {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
        </div>
        <div>
          <label style={{ fontSize: 11, fontWeight: 700, color: "#8B4513" }}>Distal (mm)</label>
          <select value={d.blD || ""} onChange={(e) => up(sel, "blD", e.target.value)}
            style={{ width: 70, padding: "5px 4px", borderRadius: 5, border: `1.5px solid ${parseFloat(d.blD) >= 3 ? C.d : C.b}`, fontSize: 14, fontWeight: 700, background: parseFloat(d.blD) >= 3 ? C.dL : "#FFF", color: parseFloat(d.blD) >= 3 ? C.d : C.t }}>
            <option value="">—</option>
            {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
        </div>
        <span style={{ fontSize: 11, color: "#8B4513", paddingBottom: 6 }}>Periapical Rx</span>
      </div>

      {dx && (
        <div style={{ padding: "10px 14px", borderRadius: 8, background: dx.bg, border: `2px solid ${dx.color}`, marginTop: 12, display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ fontSize: 22 }}>{dx.icon}</div>
          <div>
            <div style={{ fontSize: 14, fontWeight: 900, color: dx.color }}>{dx.level}</div>
            <div style={{ fontSize: 11, color: dx.color, opacity: 0.8 }}>{dx.desc}</div>
            <div style={{ fontSize: 10, color: C.tm, marginTop: 2 }}>PD max: {pdMax}mm | BoP: {d.bop.filter((v) => v).length}/6 | SoP: {d.sop.filter((v) => v).length}/6 | BL max: {blMax}mm</div>
          </div>
        </div>
      )}
      {dx && dx.level !== "PERI-IMPLANT HEALTH" && (
        <div style={{ marginTop: 8, padding: 10, borderRadius: 8, background: "#F8FAFB", border: `1px solid ${C.b}` }}>
          <div style={{ fontSize: 12, fontWeight: 800, color: C.hd, marginBottom: 4 }}>Treatment Protocol</div>
          <div style={{ fontSize: 11, fontWeight: 700, color: C.p, marginBottom: 2 }}>Non-surgical Therapy</div>
          <div style={{ fontSize: 11, color: C.t, marginBottom: 6, lineHeight: 1.5 }}>
            {"\u2022"} Mechanical debridement{"\n"}
            {"\u2022"} OHI (Oral Hygiene Instructions){"\n"}
            {"\u2022"} Adjunctive: air-polishing, Er:YAG, pharmacotherapy
          </div>
          {dx.level === "PERI-IMPLANTITIS" && (<>
            <div style={{ fontSize: 11, fontWeight: 700, color: C.p, marginBottom: 2 }}>Surgical Therapy</div>
            <div style={{ fontSize: 11, color: C.t, marginBottom: 4, lineHeight: 1.5 }}>
              {"\u2022"} Non-reconstructive: Flap-for-access / osseous resective{"\n"}
              {"\u2022"} Reconstructive: Bone grafts + membranes (favorable defect){"\n"}
              {"\u2022"} Decontamination: air-polishing, Er:YAG
            </div>
          </>)}
          <div style={{ fontSize: 9, color: C.tm, fontStyle: "italic" }}>AO-AAP 2024</div>
        </div>
      )}
    </div>
  );
}


// === M3: BONE DEFECTS ===
function M3({ imp, df, setDf }) {
  const ks = Object.keys(imp);
  const [sel, setSel] = useState(ks[0] || null);

  if (!ks.length) return <Alrt>Register implants first.</Alrt>;

  const d = df[sel] || { mm: "", md: "", sc: "", sv: "" };
  const up = (field, v) => setDf((p) => ({ ...p, [sel]: { ...d, [field]: v } }));

  return (
    <div>
      <div style={{ display: "flex", gap: 3, marginBottom: 10, flexWrap: "wrap" }}>
        {ks.map((k) => (
          <button key={k} onClick={() => setSel(k)}
            style={{ padding: "3px 10px", borderRadius: 14, border: `2px solid ${sel === k ? C.p : C.b}`, background: sel === k ? C.p : "#FFF", color: sel === k ? "#FFF" : C.t, fontWeight: 700, fontSize: 12, cursor: "pointer" }}>
            #{k}
          </button>
        ))}
      </div>

      <div style={{ fontSize: 12, fontWeight: 700, color: C.tm, marginBottom: 6 }}>DEFECT CLASS — Schwarz 2007 / Monje 2019</div>

      {/* Healthy / Unknown / Clear */}
      <div style={{ display: "flex", gap: 4, marginBottom: 8 }}>
        <button onClick={() => up("sc", "Healthy")}
          style={{ flex: 1, padding: "6px 8px", borderRadius: 6, cursor: "pointer", fontWeight: 700, fontSize: 12,
            background: d.sc === "Healthy" ? C.a : "#F1F5F9", color: d.sc === "Healthy" ? "#FFF" : C.a,
            border: `2px solid ${d.sc === "Healthy" ? C.a : C.b}` }}>
          {"\u2713"} Healthy
        </button>
        <button onClick={() => up("sc", "N/A")}
          style={{ flex: 1, padding: "6px 8px", borderRadius: 6, cursor: "pointer", fontWeight: 700, fontSize: 12,
            background: d.sc === "N/A" ? C.w : "#F1F5F9", color: d.sc === "N/A" ? "#FFF" : C.w,
            border: `2px solid ${d.sc === "N/A" ? C.w : C.b}` }}>
          {"\u2753"} Unknown
        </button>
        {d.sc && <button onClick={() => up("sc", "")}
          style={{ padding: "6px 10px", borderRadius: 6, cursor: "pointer", fontWeight: 700, fontSize: 12,
            background: C.dL, color: C.d, border: `2px solid ${C.d}` }}>
          {"\u2715"} Clear
        </button>}
      </div>

      {/* Class I */}
      <div style={{ fontSize: 12, fontWeight: 700, color: C.p, marginBottom: 4, opacity: 0.7 }}>CLASS I — Infraosseous defect</div>
      <div className="resp-grid-3" style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 5, marginBottom: 10 }}>
        {[
          { v: "Ia", l: "Buccal dehiscence" },
          { v: "Ib", l: "2-3 walls defect" },
          { v: "Ic", l: "Circumferential defect" },
        ].map((c) => {
          const isSel = d.sc === c.v;
          return (
            <button key={c.v} onClick={() => up("sc", c.v)}
              style={{ padding: "8px 4px", borderRadius: 8, cursor: "pointer", background: isSel ? C.p : "#FAFCFD", border: `2px solid ${isSel ? C.p : C.b}`, textAlign: "center" }}>
              <div style={{ fontWeight: 800, fontSize: 12, color: isSel ? "#FFF" : C.p }}>{c.v}</div>
              <div style={{ fontSize: 12, color: isSel ? "rgba(255,255,255,0.85)" : C.tm, marginTop: 2 }}>{c.l}</div>
            </button>
          );
        })}
      </div>

      {/* Class II */}
      <div style={{ fontSize: 12, fontWeight: 700, color: C.p, marginBottom: 4, opacity: 0.7 }}>CLASS II — Supracrestal / Horizontal defect</div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 5, marginBottom: 10 }}>
        {[{ v: "II", l: "Supracrestal / horizontal bone loss" }].map((c) => {
          const isSel = d.sc === c.v;
          return (
            <button key={c.v} onClick={() => up("sc", c.v)}
              style={{ padding: "8px", borderRadius: 8, cursor: "pointer", background: isSel ? C.p : "#FAFCFD", border: `2px solid ${isSel ? C.p : C.b}`, textAlign: "center" }}>
              <div style={{ fontWeight: 800, fontSize: 12, color: isSel ? "#FFF" : C.p, display: "inline" }}>{c.v}</div>
              <span style={{ fontSize: 12, color: isSel ? "rgba(255,255,255,0.85)" : C.tm, marginLeft: 8 }}>{c.l}</span>
            </button>
          );
        })}
      </div>

      {/* Class III */}
      <div style={{ fontSize: 12, fontWeight: 700, color: C.p, marginBottom: 4, opacity: 0.7 }}>CLASS III — Combined defect</div>
      <div className="resp-grid-3" style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 5, marginBottom: 10 }}>
        {[
          { v: "IIIa", l: "Buccal dehiscence + horizontal BL" },
          { v: "IIIb", l: "2-3 walls defect + horizontal BL" },
          { v: "IIIc", l: "Circumferential + horizontal BL" },
        ].map((c) => {
          const isSel = d.sc === c.v;
          return (
            <button key={c.v} onClick={() => up("sc", c.v)}
              style={{ padding: "8px 4px", borderRadius: 8, cursor: "pointer", background: isSel ? C.p : "#FAFCFD", border: `2px solid ${isSel ? C.p : C.b}`, textAlign: "center" }}>
              <div style={{ fontWeight: 800, fontSize: 12, color: isSel ? "#FFF" : C.p }}>{c.v}</div>
              <div style={{ fontSize: 12, color: isSel ? "rgba(255,255,255,0.85)" : C.tm, marginTop: 2 }}>{c.l}</div>
            </button>
          );
        })}
      </div>

      {/* Severity */}
      <div style={{ fontSize: 12, fontWeight: 700, color: C.tm, marginBottom: 6 }}>SEVERITY — Monje et al. 2019</div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr auto", gap: 5 }}>
        {[{ v: "S", l: "Slight", x: "3-4mm / <25% implant length", c: C.a }, { v: "M", l: "Moderate", x: "4-5mm / \u226525-50% implant length", c: C.w }, { v: "A", l: "Advanced", x: ">6mm / >50% implant length", c: C.d }].map((s) => (
          <button key={s.v} onClick={() => up("sv", s.v)}
            style={{ padding: "8px 4px", borderRadius: 8, cursor: "pointer", textAlign: "center", background: d.sv === s.v ? s.c : "#F8FAFB", color: d.sv === s.v ? "#FFF" : C.t, border: `2px solid ${d.sv === s.v ? s.c : C.b}`, fontWeight: 700 }}>
            <div style={{ fontSize: 12 }}>Grade {s.v}</div>
            <div style={{ fontSize: 12, fontWeight: 600 }}>{s.l}</div>
            <div style={{ fontSize: 12, fontWeight: 400, marginTop: 1 }}>{s.x}</div>
          </button>
        ))}
        {d.sv && <button onClick={() => up("sv", "")}
          style={{ padding: "8px", borderRadius: 8, cursor: "pointer", background: "#F1F5F9", color: C.tm, border: `2px solid ${C.b}`, fontWeight: 700, fontSize: 12, alignSelf: "stretch", display: "flex", alignItems: "center" }}>
          {"\u2715"}
        </button>}
      </div>

      {/* Summary */}
      {d.sc && d.sc !== "Healthy" && d.sc !== "N/A" && d.sv && (
        <div style={{ marginTop: 10, padding: "8px 12px", borderRadius: 6, background: d.sv === "A" ? C.dL : d.sv === "M" ? C.wL : C.aL, fontSize: 12, fontWeight: 600, color: d.sv === "A" ? C.d : d.sv === "M" ? "#8B6914" : "#1A7A5A" }}>
          Defect: <b>Class {d.sc}</b> — Severity: <b>{d.sv === "S" ? "Slight" : d.sv === "M" ? "Moderate" : "Advanced"}</b>
        </div>
      )}
      {d.sc === "Healthy" && <div style={{ marginTop: 10, padding: "8px 12px", borderRadius: 6, background: C.aL, fontSize: 12, fontWeight: 600, color: "#1A7A5A" }}>{"\u2713"} No bone defect detected</div>}
      {d.sc === "N/A" && <div style={{ marginTop: 10, padding: "8px 12px", borderRadius: 6, background: C.wL, fontSize: 12, fontWeight: 600, color: "#8B6914" }}>{"\u2753"} Pending surgical evaluation</div>}
    </div>
  );
}

// === M4: PSTD ===
function M4({ imp, pstd, setPstd }) {
  const ks = Object.keys(imp);
  const [sel, setSel] = useState(ks[0] || null);

  if (!ks.length) return <Alrt>Register implants first.</Alrt>;

  const d = pstd[sel] || { cls: "", sub: "" };
  const setCls = (v) => setPstd((p) => ({ ...p, [sel]: { cls: v, sub: "" } }));
  const setSub = (v) => setPstd((p) => ({ ...p, [sel]: { ...d, sub: v } }));
  const cls = d.cls;
  const sub = d.sub;
  const cc = [
    { v: "I", d: "Margin at correct position; color visible through mucosa and/or lack of KT/thickness" },
    { v: "II", d: "Soft tissue margin apical to ideal position; crown profile inside (palatal) the imaginary curve line of adjacent teeth" },
    { v: "III", d: "Soft tissue margin apical to ideal position; crown profile outside (facial) the curve line; implant head inside the line (after crown removal)" },
    { v: "IV", d: "Soft tissue margin apical to ideal position; crown profile outside (facial) the curve line; implant head outside the line (buccally displaced)" },
  ];
  const treatments = {
    Ia: "CAF or tunnel + CTG (or graft substitutes)",
    Ib: "Combined prosthetic-surgical approach",
    IIa: "No crown removal, CAF + CTG",
    IIb: "Combined prosthetic-surgical approach",
    IIc: "Soft tissue augmentation with submerged healing",
    IIIa: "Crown removal, CAF + CTG",
    IIIb: "Combined prosthetic-surgical approach",
    IIIc: "Soft tissue augmentation with submerged healing",
    IVa: "Combined prosthetic-surgical approach",
    IVb: "Soft tissue augmentation with submerged healing",
    IVc: "Implant removal",
  };
  const subDefs = [
    { v: "a", d: "Both papillae \u22653mm coronal to ideal soft tissue margin" },
    { v: "b", d: "At least one papilla \u22651mm but <3mm coronal to ideal margin" },
    { v: "c", d: "At least one papilla <1mm coronal to ideal margin" },
  ];
  const availSubs = cls === "I" ? subDefs.filter((s) => s.v !== "c") : subDefs;
  const tx = cls && sub ? treatments[cls + sub] : null;

  return (
    <div>
      <div style={{ fontSize: 13, fontWeight: 800, color: C.hd, marginBottom: 4 }}>PSTD Classification</div>
      <div style={{ fontSize: 11, color: C.tm, marginBottom: 8 }}>Zucchelli, Tavelli, Stefanini et al. 2019 — Facial Peri-implant Soft Tissue Dehiscence/Deficiency</div>

      <div style={{ display: "flex", gap: 3, marginBottom: 10, flexWrap: "wrap" }}>
        {ks.map((k) => (
          <button key={k} onClick={() => setSel(k)}
            style={{ padding: "3px 10px", borderRadius: 14, border: `2px solid ${sel === k ? C.p : C.b}`, background: sel === k ? C.p : "#FFF", color: sel === k ? "#FFF" : C.t, fontWeight: 700, fontSize: 12, cursor: "pointer" }}>
            #{k}
          </button>
        ))}
      </div>

      {/* Healthy / Unknown / Clear */}
      <div style={{ display: "flex", gap: 4, marginBottom: 8 }}>
        <button onClick={() => setCls("Healthy")}
          style={{ flex: 1, padding: "6px 8px", borderRadius: 6, cursor: "pointer", fontWeight: 700, fontSize: 12,
            background: cls === "Healthy" ? C.a : "#F1F5F9", color: cls === "Healthy" ? "#FFF" : C.a,
            border: `2px solid ${cls === "Healthy" ? C.a : C.b}` }}>
          {"\u2713"} No PSTD
        </button>
        <button onClick={() => setCls("N/A")}
          style={{ flex: 1, padding: "6px 8px", borderRadius: 6, cursor: "pointer", fontWeight: 700, fontSize: 12,
            background: cls === "N/A" ? C.w : "#F1F5F9", color: cls === "N/A" ? "#FFF" : C.w,
            border: `2px solid ${cls === "N/A" ? C.w : C.b}` }}>
          {"\u2753"} Unknown
        </button>
        {cls && <button onClick={() => { setCls(""); setSub(""); }}
          style={{ padding: "6px 10px", borderRadius: 6, cursor: "pointer", fontWeight: 700, fontSize: 12,
            background: C.dL, color: C.d, border: `2px solid ${C.d}` }}>
          {"\u2715"} Clear
        </button>}
      </div>

      {/* Classes */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 5, marginBottom: 10 }}>
        {cc.map((c) => (
          <button key={c.v} onClick={() => setCls(c.v)}
            style={{ padding: 8, borderRadius: 7, textAlign: "left", cursor: "pointer", background: cls === c.v ? C.pL : "#FAFCFD", border: `2px solid ${cls === c.v ? C.p : C.b}` }}>
            <div style={{ fontWeight: 800, fontSize: 14, color: C.p }}>Class {c.v}</div>
            <div style={{ fontSize: 10, color: C.tm, marginTop: 2, lineHeight: 1.3 }}>{c.d}</div>
          </button>
        ))}
      </div>

      {/* Subclasses */}
      {cls && !["Healthy", "N/A"].includes(cls) && (
        <>
          <div style={{ fontSize: 12, fontWeight: 700, color: C.tm, marginBottom: 4 }}>SUBCLASS — Papilla dimension</div>
          <div style={{ display: "grid", gridTemplateColumns: cls === "I" ? "1fr 1fr" : "1fr 1fr 1fr", gap: 5, marginBottom: 10 }}>
            {availSubs.map((s) => (
              <button key={s.v} onClick={() => setSub(s.v)}
                style={{ padding: "6px 6px", borderRadius: 6, cursor: "pointer", textAlign: "center", background: sub === s.v ? C.p : "#F8FAFB", color: sub === s.v ? "#FFF" : C.t, border: `2px solid ${sub === s.v ? C.p : C.b}`, fontWeight: 700 }}>
                <div style={{ fontSize: 14 }}>{s.v}</div>
                <div style={{ fontSize: 9, fontWeight: 400, marginTop: 2, lineHeight: 1.2 }}>{s.d}</div>
              </button>
            ))}
            {sub && <button onClick={() => setSub("")}
              style={{ padding: "6px 8px", borderRadius: 6, cursor: "pointer", background: "#F1F5F9", color: C.tm, border: `2px solid ${C.b}`, fontWeight: 700, fontSize: 12, display: "flex", alignItems: "center", justifyContent: "center" }}>
              {"\u2715"}
            </button>}
          </div>
          {tx && (
            <div style={{ padding: "8px 12px", borderRadius: 6, background: cls === "IV" && sub === "c" ? C.dL : C.pL, border: `1px solid ${cls === "IV" && sub === "c" ? C.d : C.p}`, fontSize: 12 }}>
              <div style={{ fontWeight: 800, color: C.p }}>Class {cls}{sub}</div>
              <div style={{ fontWeight: 600, color: cls === "IV" && sub === "c" ? C.d : C.t, marginTop: 2 }}>Tx: {tx}</div>
            </div>
          )}
        </>
      )}
      {cls === "Healthy" && <Alrt type="success">{"\u2713"} <b>No PSTD</b> — No facial peri-implant soft tissue dehiscence/deficiency detected.</Alrt>}
      {cls === "N/A" && <Alrt type="warning">{"\u2753"} <b>Pending</b> — Classification pending clinical/prosthetic evaluation.</Alrt>}
    </div>
  );
}

// === M5: RISK FACTORS ===
function M5({ risk, setRisk }) {
  const up = (k, v) => setRisk((p) => ({ ...p, [k]: v }));
  const sel = (k, label, opts) => {
    const v = risk[k] || "";
    const isH = (k === "smoking" && v && v !== "No" && !v.includes(">10y")) || v === "\u22657%" || v === ">30" || (v === "Yes" && k === "histPerio") || v === "None" || v === "Excessive" || (k === "cement" && v === "Yes") || v === "IV" || v === "C";
    const isM = v === "Irregular" || v === "25-30" || v === "<7%" || v === "6 months" || v === "II" || v === "III" || v === "B" || v === "<2mm" || v === "Buccal" || v === ">30\u00B0" || v === "Matched" || v === "Dehiscence" || v === "Immediate";
    const bc = isH ? C.d : isM ? C.w : C.b;
    return (
      <div key={k}>
        <label style={{ fontSize: 11, fontWeight: 700, color: C.tm }}>{label}</label>
        <select value={v} onChange={(e) => up(k, e.target.value)} style={{ width: "100%", padding: "5px 7px", borderRadius: 5, border: "2px solid " + bc, fontSize: 12, background: "#FFF", fontWeight: v ? 600 : 400 }}>
          <option value="">Select...</option>
          {opts.map((o) => <option key={o}>{o}</option>)}
        </select>
      </div>
    );
  };

  let highC = 0, modC = 0;
  if (risk.smoking && risk.smoking !== "No") highC++;
  if (risk.hba1c === "\u22657%") highC++; else if (risk.hba1c === "<7%") modC++;
  if (risk.bmi === ">30") highC++; else if (risk.bmi === "25-30") modC++;
  if (risk.histPerio === "Yes") highC++;
  if (risk.comp === "None") highC++; else if (risk.comp === "Irregular") modC++;
  if (risk.stage === "IV") highC++; else if (risk.stage === "III") modC++; else if (risk.stage === "II") modC++;
  if (risk.grade === "C") highC++; else if (risk.grade === "B") modC++;
  if (risk.alcohol === "Excessive") modC++;
  const lvl = highC >= 2 ? { l: "HIGH", c: C.d, bg: C.dL } : (modC >= 2 || highC >= 1) ? { l: "MODERATE", c: C.w, bg: C.wL } : { l: "LOW", c: C.a, bg: C.aL };

  return (
    <div>
      <div style={{ fontSize: 13, fontWeight: 800, color: C.hd, marginBottom: 4 }}>Risk Factor Assessment for PID</div>
      <div style={{ fontSize: 11, color: C.tm, marginBottom: 8 }}>WW2017 / AO-AAP Consensus 2024 (Wang et al.)</div>

      <div style={{ padding: "6px 10px", background: "#FAFCFD", borderRadius: 6, border: "1px solid " + C.b, marginBottom: 8 }}>
        <div style={{ fontSize: 12, fontWeight: 700, color: C.p, marginBottom: 6 }}>BEHAVIORAL, SYSTEMIC & PATIENT-RELATED</div>
        <div className="resp-grid-3" style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 6 }}>
          {sel("histPerio", "History of Periodontitis", ["No", "Yes"])}
          {sel("stage", "Periodontitis Stage", ["I", "II", "III", "IV"])}
          {sel("grade", "Periodontitis Grade", ["A", "B", "C"])}
          {sel("smoking", "Smoking", ["No", "Former (>10y)", "Former (\u226410y)", "<10/day", "\u226510/day"])}
          {sel("hba1c", "HbA1c (Diabetes)", ["<7% (Controlled)", "\u22657% (Uncontrolled)", "No Diabetes"])}
          {sel("bmi", "BMI / Metabolic", ["<25 (Normal)", "25-30 (Overweight)", ">30 (Obese/MetS)"])}
          {sel("alcohol", "Alcohol", ["No/Moderate", "Excessive"])}
          {sel("depression", "Depression/Medication", ["No", "Yes"])}
          {sel("comp", "SPT Compliance", ["Regular (\u22645mo)", "6 months", "Irregular/Casual", "None"])}
        </div>
      </div>

      <div style={{ padding: "6px 10px", background: "#FAFCFD", borderRadius: 6, border: "1px solid " + C.b, marginBottom: 8 }}>
        <div style={{ fontSize: 12, fontWeight: 700, color: C.p, marginBottom: 6 }}>LOCAL FACTORS & PROSTHETIC DESIGN</div>
        <div className="resp-grid-3" style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 6 }}>
          {sel("implantPos", "Implant Position", ["Ideal", "Buccal", "Too apical (>6mm)", "Inadequate MD space (<3mm)"])}
          {sel("kmStatus", "Keratinized Mucosa", ["\u22652mm (Adequate)", "<2mm (Inadequate)"])}
          {sel("mucosaThk", "Mucosal Thickness", ["\u22652mm (Thick)", "<2mm (Thin)"])}
          {sel("abutHeight", "Transmucosal Abutment Height", ["\u22652mm", "<2mm"])}
          {sel("emergAngle", "Emergence Angle", ["\u226430\u00B0", ">30\u00B0 (Convex)"])}
          {sel("platformMatch", "Platform", ["Platform-switched", "Platform-matched"])}
          {sel("cement", "Submucosal Cement", ["No", "Yes"])}
          {sel("buccalBone", "Buccal Bone", ["Intact", "Dehiscence"])}
          {sel("placement", "Placement Protocol", ["Delayed", "Early", "Immediate"])}
        </div>
      </div>

      <div style={{ padding: "10px 14px", borderRadius: 8, background: lvl.bg, border: `2px solid ${lvl.c}`, marginTop: 4, display: "flex", alignItems: "center", gap: 10 }}>
        <div style={{ fontSize: 22 }}>{lvl.l === "HIGH" ? "\u{1F6A8}" : lvl.l === "MODERATE" ? "\u26A0\uFE0F" : "\u2705"}</div>
        <div>
          <div style={{ fontSize: 14, fontWeight: 900, color: lvl.c }}>COMPOSITE RISK: {lvl.l}</div>
          <div style={{ fontSize: 11, color: lvl.c, opacity: 0.8 }}>{lvl.l === "HIGH" ? "\u22652 high-risk factors — Close monitoring and risk mitigation required" : lvl.l === "MODERATE" ? "\u22652 moderate or 1 high-risk factor — Regular SPT and risk management" : "All factors low risk — Continue standard SPT"}</div>
          <div style={{ fontSize: 10, color: C.tm, marginTop: 2 }}>High: {highC} | Moderate: {modC}</div>
        </div>
      </div>
    </div>
  );
}


// === SHARED CHART HELPERS ===
const radarAngles = [270, 330, 30, 90, 150, 210].map((a) => (a * Math.PI) / 180);
const radarPoint = (cx, cy, maxR, angle, val) => [cx + (val / 10) * maxR * Math.cos(angle), cy + (val / 10) * maxR * Math.sin(angle)];

function calcRisk(risk) {
  let highC = 0, modC = 0;
  if (risk.smoking && risk.smoking !== "No" && risk.smoking !== "Former (>10y)") highC++;
  if (risk.hba1c && risk.hba1c === "\u22657%") highC++; else if (risk.hba1c && risk.hba1c === "<7%") modC++;
  if (risk.bmi && risk.bmi === ">30") highC++; else if (risk.bmi && risk.bmi === "25-30") modC++;
  if (risk.histPerio === "Yes") highC++;
  if (risk.comp === "None") highC++; else if (risk.comp && (risk.comp === "Irregular" || risk.comp === "6 months")) modC++;
  if (risk.stage === "IV") highC++; else if (risk.stage === "III") modC++; else if (risk.stage === "II") modC++;
  if (risk.grade === "C") highC++; else if (risk.grade === "B") modC++;
  if (risk.alcohol === "Excessive") modC++;
  if (risk.depression === "Yes") modC++;
  if (risk.kmStatus && risk.kmStatus === "<2mm") modC++;
  if (risk.mucosaThk && risk.mucosaThk === "<2mm") modC++;
  if (risk.cement === "Yes") highC++;
  if (risk.implantPos && risk.implantPos !== "Ideal") modC++;
  if (highC >= 2) return { l: "HIGH", c: C.d, bg: C.dL };
  if (modC >= 2 || highC >= 1) return { l: "MODERATE", c: C.w, bg: C.wL };
  return { l: "LOW", c: C.a, bg: C.aL };
}

// === 3D IMPLANT VIEWER (Three.js — lazy loaded) ===

const V3D_ANGLES = [270, 330, 30, 90, 150, 210].map((a) => (a * Math.PI) / 180);

function Viewer3D({ visits, sites, mrData, hasBaseline }) {
  const mountRef = useRef(null);
  const [vidx, setVidx] = useState(visits.length - 1);
  const [paused, setPaused] = useState(true);
  const [threeLoaded, setThreeLoaded] = useState(false);
  const pausedRef = useRef(true);
  const sceneRef = useRef(null);
  const probeRef = useRef(null);
  const rendRef = useRef(null);
  const camRef = useRef(null);
  const threeRef = useRef(null);
  const distRef = useRef(6);
  const mouseRef = useRef({ down: false, x: 0, y: 0, rX: 0.4, rY: 0 });

  useEffect(() => {
    import("three").then((mod) => { threeRef.current = mod; setThreeLoaded(true); }).catch(() => {});
  }, []);

  const buildProbes = (v) => {
    const T = threeRef.current;
    if (!T) return null;
    const g = new T.Group();
    const pd = Array.isArray(v.pd) ? v.pd : [0, 0, 0, 0, 0, 0];
    const bp = Array.isArray(v.bop) ? v.bop : [false, false, false, false, false, false];
    const mr = Array.isArray(mrData) ? mrData.map((x) => parseFloat(x) || 0) : [0, 0, 0, 0, 0, 0];
    const blM = v.blM || 0, blD = v.blD || 0;

    // Implant body (screw)
    const screwGeo = new T.CylinderGeometry(0.35, 0.3, 3.2, 16);
    const screwMat = new T.MeshPhongMaterial({ color: 0x546E7A, shininess: 80 });
    const screw = new T.Mesh(screwGeo, screwMat);
    screw.position.y = -0.2;
    g.add(screw);

    // Threads
    for (let t = 0; t < 7; t++) {
      const threadGeo = new T.TorusGeometry(0.36, 0.03, 8, 32);
      const threadMat = new T.MeshPhongMaterial({ color: 0x37474F });
      const thread = new T.Mesh(threadGeo, threadMat);
      thread.rotation.x = Math.PI / 2;
      thread.position.y = 0.9 - t * 0.45;
      g.add(thread);
    }

    // Abutment
    const abutGeo = new T.CylinderGeometry(0.2, 0.3, 0.6, 12);
    const abutMat = new T.MeshPhongMaterial({ color: 0x78909C });
    const abut = new T.Mesh(abutGeo, abutMat);
    abut.position.y = 1.7;
    g.add(abut);

    // Bone ring with defect
    const boneLoss = [(blM + blD) / 2, blD, blD, (blM + blD) / 2, blM, blM];
    for (let si = 0; si < 6; si++) {
      const avg = (boneLoss[si] + boneLoss[(si + 1) % 6]) / 2;
      const startY = 1.0 - (avg / 10) * 3;
      const remH = Math.max(2.5 - (avg / 10) * 3, 0.2);
      const a1 = V3D_ANGLES[si], a2 = V3D_ANGLES[(si + 1) % 6];
      const shape = new T.Shape();
      shape.moveTo(0.55 * Math.cos(a1), 0.55 * Math.sin(a1));
      shape.lineTo(0.95 * Math.cos(a1), 0.95 * Math.sin(a1));
      shape.lineTo(0.95 * Math.cos(a2), 0.95 * Math.sin(a2));
      shape.lineTo(0.55 * Math.cos(a2), 0.55 * Math.sin(a2));
      shape.closePath();
      const bm = new T.Mesh(
        new T.ExtrudeGeometry(shape, { depth: remH, bevelEnabled: false }),
        new T.MeshPhongMaterial({ color: avg >= 3 ? 0xC4956A : 0xD4BC9A, transparent: true, opacity: avg >= 3 ? 0.7 : 0.5 })
      );
      bm.rotation.x = -Math.PI / 2;
      bm.position.y = startY;
      g.add(bm);
    }

    // Gum per-site with MR
    for (let si = 0; si < 6; si++) {
      const mrVal = mr[si] || 0;
      const gumY = 1.4 - (mrVal / 10) * 3;
      const a1 = V3D_ANGLES[si], a2 = V3D_ANGLES[(si + 1) % 6];
      const gs = new T.Shape();
      gs.moveTo(0.5 * Math.cos(a1), 0.5 * Math.sin(a1));
      gs.lineTo(0.85 * Math.cos(a1), 0.85 * Math.sin(a1));
      gs.lineTo(0.85 * Math.cos(a2), 0.85 * Math.sin(a2));
      gs.lineTo(0.5 * Math.cos(a2), 0.5 * Math.sin(a2));
      gs.closePath();
      const gm = new T.Mesh(
        new T.ExtrudeGeometry(gs, { depth: 0.3, bevelEnabled: false }),
        new T.MeshPhongMaterial({ color: 0xE57373, transparent: true, opacity: 0.35 })
      );
      gm.rotation.x = -Math.PI / 2;
      gm.position.y = gumY;
      g.add(gm);
    }

    // Threshold ring at 6mm
    const thMesh = new T.Mesh(
      new T.TorusGeometry(0.7, 0.01, 8, 48),
      new T.MeshPhongMaterial({ color: 0xDC3545, transparent: true, opacity: 0.5 })
    );
    thMesh.rotation.x = Math.PI / 2;
    thMesh.position.y = 1.4 - (6 / 10) * 3.5;
    g.add(thMesh);

    // Probing lines
    V3D_ANGLES.forEach((a, i) => {
      const d = pd[i] || 0;
      const bop = bp[i];
      const r = 0.5;
      const x = r * Math.cos(a);
      const z = r * Math.sin(a);
      const h = Math.max((d / 10) * 3.5, 0.05);
      const isAlert = d >= 6;

      const lineMesh = new T.Mesh(
        new T.CylinderGeometry(0.02, 0.02, h, 8),
        new T.MeshPhongMaterial({ color: isAlert ? 0xDC3545 : bop ? 0xF0AD4E : 0x0F5B8C })
      );
      lineMesh.position.set(x, 1.4 - h / 2, z);
      g.add(lineMesh);

      const tipMesh = new T.Mesh(
        new T.SphereGeometry(0.06, 10, 10),
        new T.MeshPhongMaterial({ color: isAlert ? 0xDC3545 : bop ? 0xF0AD4E : 0x4A9ED6 })
      );
      tipMesh.position.set(x, 1.4 - h, z);
      g.add(tipMesh);
    });

    return g;
  };

  useEffect(() => {
    if (!mountRef.current || !threeLoaded) return;
    const T = threeRef.current;
    const w = mountRef.current.clientWidth, h = 350;
    const scene = new T.Scene();
    scene.background = new T.Color(0xf0f4f8);
    const cam = new T.PerspectiveCamera(40, w / h, 0.1, 100);
    cam.position.set(0, 2, 6);
    cam.lookAt(0, 0, 0);
    const rend = new T.WebGLRenderer({ antialias: true });
    rend.setSize(w, h);
    rend.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    mountRef.current.innerHTML = "";
    mountRef.current.appendChild(rend.domElement);
    scene.add(new T.AmbientLight(0xffffff, 0.6));
    const dLight = new T.DirectionalLight(0xffffff, 0.8);
    dLight.position.set(3, 5, 4);
    scene.add(dLight);
    sceneRef.current = scene;
    camRef.current = cam;
    rendRef.current = rend;

    const probes = buildProbes(visits[vidx]);
    scene.add(probes);
    probeRef.current = probes;

    let raf;
    const animate = () => {
      raf = requestAnimationFrame(animate);
      if (!pausedRef.current) mouseRef.current.rY += 0.005;
      const m = mouseRef.current;
      cam.position.x = distRef.current * Math.sin(m.rY) * Math.cos(m.rX);
      cam.position.y = distRef.current * Math.sin(m.rX) + 0.5;
      cam.position.z = distRef.current * Math.cos(m.rY) * Math.cos(m.rX);
      cam.lookAt(0, 0.3, 0);
      rend.render(scene, cam);
    };
    animate();

    const onDown = (e) => { mouseRef.current.down = true; mouseRef.current.x = e.clientX; mouseRef.current.y = e.clientY; };
    const onUp = () => { mouseRef.current.down = false; };
    const onMove = (e) => {
      if (!mouseRef.current.down) return;
      mouseRef.current.rY += (e.clientX - mouseRef.current.x) * 0.01;
      mouseRef.current.rX = Math.max(-1, Math.min(1.2, mouseRef.current.rX + (e.clientY - mouseRef.current.y) * 0.01));
      mouseRef.current.x = e.clientX; mouseRef.current.y = e.clientY;
    };
    const onWheel = (e) => { distRef.current = Math.max(3, Math.min(12, distRef.current + e.deltaY * 0.01)); };
    const el = rend.domElement;
    el.addEventListener("mousedown", onDown); el.addEventListener("mouseup", onUp);
    el.addEventListener("mousemove", onMove); el.addEventListener("wheel", onWheel);
    el.addEventListener("touchstart", (e) => { const t = e.touches[0]; onDown({ clientX: t.clientX, clientY: t.clientY }); });
    el.addEventListener("touchend", onUp);
    el.addEventListener("touchmove", (e) => { const t = e.touches[0]; onMove({ clientX: t.clientX, clientY: t.clientY }); });

    return () => { cancelAnimationFrame(raf); rend.dispose(); };
  }, [threeLoaded]);

  useEffect(() => {
    if (!sceneRef.current || !probeRef.current) return;
    sceneRef.current.remove(probeRef.current);
    const np = buildProbes(visits[vidx]);
    sceneRef.current.add(np);
    probeRef.current = np;
    if (rendRef.current && camRef.current) rendRef.current.render(sceneRef.current, camRef.current);
  }, [vidx, visits]);

  if (!threeLoaded) return (
    <div style={{ background: "#F0F4F8", borderRadius: 8, padding: 20, marginBottom: 10, textAlign: "center", color: C.tm, fontSize: 12 }}>
      Loading 3D viewer... (requires Vite/Vercel environment)
    </div>
  );

  return (
    <div style={{ background: "#F0F4F8", borderRadius: 8, padding: 8, marginBottom: 10 }}>
      <div style={{ fontSize: 12, fontWeight: 700, color: C.tm, marginBottom: 4 }}>3D IMPLANT PROBING VIEWER</div>
      <div ref={mountRef} style={{ borderRadius: 6, overflow: "hidden", cursor: "grab" }} />
      <div style={{ display: "flex", gap: 4, marginTop: 6, alignItems: "center", flexWrap: "wrap" }}>
        <button onClick={() => { setPaused((p) => { pausedRef.current = !p; return !p; }); }}
          style={{ padding: "4px 12px", borderRadius: 5, border: `1px solid ${C.p}`, background: paused ? "#FFF" : C.p, color: paused ? C.p : "#FFF", fontWeight: 700, fontSize: 11, cursor: "pointer" }}>
          {paused ? "\u25B6 Rotate" : "\u23F8 Pause"}
        </button>
        {visits.map((v, i) => (
          <button key={i} onClick={() => setVidx(i)}
            style={{ padding: "3px 8px", borderRadius: 10, border: `1.5px solid ${vidx === i ? C.p : C.b}`, background: vidx === i ? C.p : "#FFF", color: vidx === i ? "#FFF" : C.t, fontWeight: 700, fontSize: 10, cursor: "pointer" }}>
            {v.isBaseline ? "BL" : "V" + (hasBaseline ? i : i + 1)} {v.dt}
          </button>
        ))}
      </div>
      <div style={{ display: "flex", gap: 8, marginTop: 4, fontSize: 10, color: C.tm }}>
        <span>{"\u{1F535}"} PD &lt;6mm</span> <span style={{ color: "#DC3545" }}>{"\u{1F534}"} PD {"\u2265"}6mm</span> <span style={{ color: "#F0AD4E" }}>{"\u{1F7E1}"} BoP+</span>
      </div>
    </div>
  );
}

// === TREND BAR CHART (Chart.js) ===
function TrendBarChart({ visits, hasBaseline }) {
  if (!visits.length) return null;
  const maxY = 10;
  const chartW = 600, chartH = 220, padL = 35, padR = 10, padT = 15, padB = 50;
  const plotW = chartW - padL - padR, plotH = chartH - padT - padB;
  const n = visits.length;
  const groupW = plotW / n;
  const barW = Math.min(groupW * 0.18, 20);
  const gap = 2;
  const yScale = (v) => padT + plotH - (v / maxY) * plotH;
  const colors = { pd: "#185FA5", blM: "#8B4513", blD: "#C4956A", bop: "#E24B4A" };

  return (
    <svg viewBox={`0 0 ${chartW} ${chartH}`} style={{ width: "100%", display: "block" }}>
      {/* Y axis grid + labels */}
      {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => (
        <g key={v}>
          <line x1={padL} y1={yScale(v)} x2={chartW - padR} y2={yScale(v)} stroke={v === 6 ? "#DC354540" : "#E8E8E8"} strokeWidth={v === 6 ? 1 : 0.4} strokeDasharray={v === 6 ? "5 3" : ""} />
          <text x={padL - 4} y={yScale(v) + 3} textAnchor="end" fontSize="8" fill="#999">{v}</text>
        </g>
      ))}
      {/* Threshold label */}
      <text x={chartW - padR} y={yScale(6) - 3} textAnchor="end" fontSize="7" fill="#DC3545">PD threshold 6mm</text>
      {/* Y axis title */}
      <text x={8} y={padT + plotH / 2} textAnchor="middle" fontSize="8" fill="#999" transform={`rotate(-90, 8, ${padT + plotH / 2})`}>mm / count</text>
      {/* Bars per visit */}
      {visits.map((v, i) => {
        const pdMax = Array.isArray(v.pd) ? Math.max(...v.pd) : v.pd || 0;
        const blM = v.blM || 0, blD = v.blD || 0;
        const bopC = Array.isArray(v.bop) ? v.bop.filter((b) => b).length : 0;
        const cx = padL + i * groupW + groupW / 2;
        const bars = [
          { val: pdMax, color: colors.pd, offset: -1.5 },
          { val: blM, color: colors.blM, offset: -0.5 },
          { val: blD, color: colors.blD, offset: 0.5 },
          { val: bopC, color: colors.bop, offset: 1.5 },
        ];
        const label = v.isBaseline ? "Baseline" : "Visit " + (hasBaseline ? i : i + 1);
        return (
          <g key={i}>
            {bars.map((b, bi) => {
              const bx = cx + b.offset * (barW + gap) - barW / 2;
              const bh = Math.max((b.val / maxY) * plotH, 1);
              return (
                <g key={bi}>
                  <rect x={bx} y={yScale(b.val)} width={barW} height={bh} rx={2} fill={b.color} />
                  {b.val > 0 && <text x={bx + barW / 2} y={yScale(b.val) - 3} textAnchor="middle" fontSize="7" fontWeight="700" fill={b.color}>{b.val}</text>}
                </g>
              );
            })}
            <text x={cx} y={chartH - padB + 14} textAnchor="middle" fontSize="8" fontWeight="700" fill={v.isBaseline ? "#0F5B8C" : "#555"}>{label}</text>
            <text x={cx} y={chartH - padB + 24} textAnchor="middle" fontSize="7" fill="#999">{v.dt}</text>
          </g>
        );
      })}
    </svg>
  );
}

// === M6: MONITORING ===
function M6({ imp, pat, pb, df, pstd, risk, visits, setVisits }) {
  const ks = Object.keys(imp);
  const [selImp, setSelImp] = useState(ks[0] || null);
  const [nv, setNv] = useState({ dt: "", pd: ["", "", "", "", "", ""], bop: [false, false, false, false, false, false], sop: [false, false, false, false, false, false], mr: ["", "", "", "", "", ""], blM: "", blD: "", notes: "" });
  const [showRpt, setShowRpt] = useState(false);
  const [show3D, setShow3D] = useState(false);

  const riskRes = calcRisk(risk);

  const addVisit = () => {
    if (!selImp || !nv.dt) return;
    setVisits((p) => {
      const prev = p[selImp] || [];
      const visit = {
        dt: nv.dt, notes: nv.notes,
        pd: nv.pd.map((v) => parseFloat(v) || 0),
        bop: [...nv.bop],
        sop: [...nv.sop],
        mr: nv.mr.map((v) => parseFloat(v) || 0),
        blM: parseFloat(nv.blM) || 0,
        blD: parseFloat(nv.blD) || 0,
        pdMax: Math.max(...nv.pd.map((v) => parseFloat(v) || 0)),
        bopCount: nv.bop.filter((v) => v).length,
        sopCount: nv.sop.filter((v) => v).length,
        blMax: Math.max(parseFloat(nv.blM) || 0, parseFloat(nv.blD) || 0),
      };
      return { ...p, [selImp]: [...prev, visit].sort((a, b) => a.dt.localeCompare(b.dt)) };
    });
    setNv({ dt: "", pd: ["", "", "", "", "", ""], bop: [false, false, false, false, false, false], sop: [false, false, false, false, false, false], mr: ["", "", "", "", "", ""], blM: "", blD: "", notes: "" });
  };

  if (!ks.length) return <Alrt>Register implants in Module 1 first.</Alrt>;

  // Build baseline from M2 Parameters (pb) data
  const probData = pb[selImp] || {};
  const hasBaseline = probData.pd && probData.pd.some((v) => v);
  const baselineVisit = hasBaseline ? {
    dt: pat.date || new Date().toISOString().slice(0, 10),
    pd: (probData.pd || []).map((v) => parseFloat(v) || 0),
    bop: probData.bop || [false, false, false, false, false, false],
    sop: probData.sop || [false, false, false, false, false, false],
    mr: (probData.mr || []).map((v) => parseFloat(v) || 0),
    blM: parseFloat(probData.blM) || 0,
    blD: parseFloat(probData.blD) || 0,
    pdMax: Math.max(...(probData.pd || []).map((v) => parseFloat(v) || 0)),
    bopCount: (probData.bop || []).filter((v) => v).length,
    sopCount: (probData.sop || []).filter((v) => v).length,
    blMax: Math.max(parseFloat(probData.blM) || 0, parseFloat(probData.blD) || 0),
    notes: "Baseline (Parameters)",
    isBaseline: true,
  } : null;

  const rawVisits = visits[selImp] || [];
  const allVisits = baselineVisit ? [baselineVisit, ...rawVisits] : rawVisits;
  const vs = allVisits;
  const lt = vs.length ? vs[vs.length - 1] : null;
  const boneData = df[selImp] || {};
  const selImpData = imp[selImp] || {};

  const triggerExport = (format) => {
    if (format === "CSV") exportCSV(imp, pat, visits, pb, df, pstd, risk);
    else if (format === "JSON" || format === "FHIR JSON") exportJSON(imp, pat, visits, pb, df, pstd, risk, riskRes.l);
    else if (format === "REDCap CSV") exportREDCap(imp, pat, visits, pb);
  };

  return (
    <div>
      {!showRpt && (<>
      {/* Implant selector */}
      <div className="no-print" style={{ display: "flex", gap: 3, marginBottom: 10, flexWrap: "wrap" }}>
        {ks.map((k) => (
          <button key={k} onClick={() => setSelImp(k)}
            style={{ padding: "3px 10px", borderRadius: 14, border: `2px solid ${selImp === k ? C.p : C.b}`, background: selImp === k ? C.p : "#FFF", color: selImp === k ? "#FFF" : C.t, fontWeight: 700, fontSize: 12, cursor: "pointer" }}>
            #{k} {(imp[k] || {}).brand ? `(${(imp[k] || {}).brand})` : ""}
          </button>
        ))}
      </div>

      {/* Diagnosis from last visit */}
      {lt && (() => {
        const mPdMax = lt.pdMax || (Array.isArray(lt.pd) ? Math.max(...lt.pd) : lt.pd) || 0;
        const mBopC = lt.bopCount || (Array.isArray(lt.bop) ? lt.bop.filter((b) => b).length : 0) || 0;
        const mBlMax = lt.blMax || Math.max(lt.blM || 0, lt.blD || 0) || 0;
        const mDx = mBopC >= 1 && mPdMax >= 6 && mBlMax >= 3
          ? { level: "PERI-IMPLANTITIS", color: C.d, bg: C.dL, icon: "\u{1F6A8}" }
          : mBopC >= 1
            ? { level: "MUCOSITIS", color: "#D4850A", bg: "#FFF8E1", icon: "\u26A0\uFE0F" }
            : { level: "HEALTHY", color: C.a, bg: C.aL, icon: "\u2705" };
        return (
          <div className="print-hide" style={{ padding: "8px 12px", borderRadius: 8, background: mDx.bg, border: `2px solid ${mDx.color}`, marginBottom: 10, display: "flex", alignItems: "center", gap: 8 }}>
            <span style={{ fontSize: 18 }}>{mDx.icon}</span>
            <div>
              <span style={{ fontSize: 13, fontWeight: 900, color: mDx.color }}>{mDx.level}</span>
              <span style={{ fontSize: 11, color: C.tm, marginLeft: 8 }}>PD:{mPdMax}mm | BoP:{mBopC}/6 | BL:{mBlMax}mm (Last Visit)</span>
            </div>
          </div>
        );
      })()}

      {/* SUMMARY */}
      <div className="print-hide" style={{ background: "#FFF", borderRadius: 8, border: `1px solid ${C.b}`, padding: 10, marginBottom: 10 }}>
        <div style={{ fontSize: 12, fontWeight: 800, color: C.hd, marginBottom: 6 }}>IMPLANT #{selImp} — SUMMARY</div>
        <div className="resp-grid-3" style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 3, marginBottom: 8, fontSize: 12 }}>
          {[["Brand", selImpData.brand], ["System", selImpData.system], ["Diameter", selImpData.diameter ? selImpData.diameter + "mm" : ""], ["Length", selImpData.length ? selImpData.length + "mm" : ""], ["Surface", selImpData.surface], ["Connection", selImpData.connection],
            ["Placement", selImpData.placementTiming], ["Loading", selImpData.loadingTiming], ["Gallucci", selImpData.gallucci],
            ["Prosthesis", selImpData.prosthType], ["Retention", selImpData.retention],
            ["Abutment", selImpData.abutmentType], ["Abumt. Mat.", selImpData.abutmentMat],
            ["Soft Graft", selImpData.softGraft === "Yes" ? selImpData.softGraftType || "Yes" : selImpData.softGraft],
            ["Bone Graft", selImpData.boneGraft === "Yes" ? selImpData.boneGraftType || "Yes" : selImpData.boneGraft],
          ].filter(([, v]) => v).map(([l, v]) => (
            <div key={l}><span style={{ color: C.tm, fontWeight: 600, fontSize: 12 }}>{l}: </span><span style={{ fontWeight: 700, color: v ? C.t : C.tm }}>{v || "\u2014"}</span></div>
          ))}
        </div>

        {/* Clinical parameters summary */}
        {Object.keys(probData).length > 0 && (
          <div style={{ marginBottom: 8 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: C.p, marginBottom: 3 }}>CLINICAL PERI-IMPLANT PARAMETERS</div>
            <div style={{ display: "flex", gap: 2, flexWrap: "wrap", marginBottom: 4 }}>
              {SITES.map((s, i) => {
                const pdVal = parseInt((probData.pd || [])[i]) || 0;
                const bopVal = (probData.bop || [])[i];
                return (
                  <div key={s} style={{ padding: "2px 5px", borderRadius: 4, fontSize: 12, background: pdVal >= 6 ? C.dL : "#F1F5F9", color: pdVal >= 6 ? C.d : C.t, fontWeight: 600, border: `1px solid ${pdVal >= 6 ? C.d : C.b}` }}>
                    {s}: {pdVal}{bopVal ? " \u26A0" : ""}
                  </div>
                );
              })}
            </div>
            {(probData.blM || probData.blD) && (
              <div style={{ display: "flex", gap: 6, fontSize: 12, marginBottom: 2 }}>
                <span style={{ fontWeight: 700, color: "#8B4513" }}>PBL M: {probData.blM || 0}mm</span>
                <span style={{ fontWeight: 700, color: "#8B4513" }}>PBL D: {probData.blD || 0}mm</span>
              </div>
            )}
          </div>
        )}

        {/* PSTD summary */}
        {pstd[selImp] && pstd[selImp].cls && (
          <div style={{ marginBottom: 8 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: C.p, marginBottom: 3 }}>PSTD (Zucchelli 2019)</div>
            <Bdg color="#FFF" bg={pstd[selImp].cls === "Healthy" ? C.a : pstd[selImp].cls === "N/A" ? C.w : C.p}>
              {pstd[selImp].cls === "Healthy" ? "\u2713 No PSTD" : pstd[selImp].cls === "N/A" ? "Pending" : `Class ${pstd[selImp].cls}${pstd[selImp].sub || ""}`}
            </Bdg>
          </div>
        )}

        {/* Bone defect summary */}
        {Object.keys(boneData).length > 0 && (boneData.sc || boneData.mm || boneData.md) && (
          <div style={{ marginBottom: 8 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: C.p, marginBottom: 3 }}>BONE DEFECT</div>
            <div style={{ display: "flex", gap: 6, fontSize: 12 }}>
              {boneData.sc && <Bdg color="#FFF" bg={C.p}>{boneData.sc}</Bdg>}
              {boneData.sv && <Bdg color="#FFF" bg={boneData.sv === "A" ? C.d : boneData.sv === "M" ? C.w : C.a}>{boneData.sv}</Bdg>}
            </div>
          </div>
        )}

        {/* Risk summary */}
        {risk.stage && (
          <div>
            <div style={{ fontSize: 12, fontWeight: 700, color: C.p, marginBottom: 3 }}>RISK</div>
            <div style={{ display: "flex", gap: 4, alignItems: "center", fontSize: 12 }}>
              <Bdg color={riskRes.c} bg={riskRes.bg}>{riskRes.l}</Bdg>
              <span style={{ fontSize: 12, color: C.tm }}>Stage {risk.stage} / Grade {risk.grade}</span>
            </div>
          </div>
        )}
      </div>

      {/* ADD MONITORING VISIT */}
      <div className="no-print" style={{ background: "#F1F5F9", borderRadius: 8, padding: 10, marginBottom: 10 }}>
        <div style={{ fontSize: 12, fontWeight: 700, color: C.tm, marginBottom: 6 }}>ADD MONITORING VISIT — #{selImp}</div>
        <div style={{ marginBottom: 6 }}>
          <label style={{ fontSize: 12, fontWeight: 600, color: C.tm }}>Date</label>
          <input type="date" value={nv.dt} onChange={(e) => setNv((p) => ({ ...p, dt: e.target.value }))}
            style={{ width: 115, padding: "4px 5px", borderRadius: 4, border: `1px solid ${C.b}`, fontSize: 12, boxSizing: "border-box", marginLeft: 6 }} />
        </div>

        <div style={{ fontSize: 12, fontWeight: 700, color: C.p, marginBottom: 4, borderBottom: `1px solid ${C.b}`, paddingBottom: 2 }}>PROBING & INFLAMMATORY SIGNS</div>
        <div style={{ overflowX: "auto", marginBottom: 10 }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
            <thead>
              <tr style={{ background: C.hd, color: "#FFF" }}>
                <th style={{ padding: "4px 5px", textAlign: "left", fontSize: 12 }}>Parameter</th>
                {SITES.map((s) => <th key={s} style={{ padding: "4px 2px", textAlign: "center", fontSize: 12, minWidth: 36 }}>{s}</th>)}
              </tr>
            </thead>
            <tbody>
              <tr>
                <td style={{ padding: "3px 5px", fontWeight: 600, background: "#F8FAFB", fontSize: 12 }}>Probing Depth — PD (mm)</td>
                {SITES.map((_, i) => (
                  <td key={i} style={{ padding: 1, textAlign: "center" }}>
                    <select value={nv.pd[i]} onChange={(e) => { const arr = [...nv.pd]; arr[i] = e.target.value; setNv((p) => ({ ...p, pd: arr })); }}
                      style={{ width: 38, padding: "3px 0", textAlign: "center", borderRadius: 3, fontSize: 13, fontWeight: 700, border: `1px solid ${parseInt(nv.pd[i]) >= 6 ? C.d : C.b}`, background: parseInt(nv.pd[i]) >= 6 ? C.dL : "#FFF", color: parseInt(nv.pd[i]) >= 6 ? C.d : C.t }}>
                      <option value="">—</option>
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => <option key={v} value={v}>{v}</option>)}
                    </select>
                  </td>
                ))}
              </tr>
              <tr>
                <td style={{ padding: "3px 5px", fontWeight: 600, background: "#F8FAFB", fontSize: 12 }}>Bleeding on Probing — BoP</td>
                {SITES.map((_, i) => (
                  <td key={i} style={{ padding: 1, textAlign: "center" }}>
                    <div onClick={() => { const arr = [...nv.bop]; arr[i] = !arr[i]; setNv((p) => ({ ...p, bop: arr })); }}
                      style={{ width: 24, height: 24, borderRadius: "50%", margin: "0 auto", cursor: "pointer", background: nv.bop[i] ? C.d : "#F1F5F9", border: `2px solid ${nv.bop[i] ? C.d : C.b}`, display: "flex", alignItems: "center", justifyContent: "center", color: nv.bop[i] ? "#FFF" : C.tm, fontSize: 12, fontWeight: 700 }}>
                      {nv.bop[i] ? "+" : "\u2212"}
                    </div>
                  </td>
                ))}
              </tr>
              <tr>
                <td style={{ padding: "3px 5px", fontWeight: 600, background: "#F8FAFB", fontSize: 12 }}>Suppuration on Probing — SoP</td>
                {SITES.map((_, i) => (
                  <td key={i} style={{ padding: 1, textAlign: "center" }}>
                    <div onClick={() => { const arr = [...nv.sop]; arr[i] = !arr[i]; setNv((p) => ({ ...p, sop: arr })); }}
                      style={{ width: 24, height: 24, borderRadius: "50%", margin: "0 auto", cursor: "pointer", background: nv.sop[i] ? C.w : "#F1F5F9", border: `2px solid ${nv.sop[i] ? C.w : C.b}`, display: "flex", alignItems: "center", justifyContent: "center", color: nv.sop[i] ? "#FFF" : C.tm, fontSize: 12, fontWeight: 700 }}>
                      {nv.sop[i] ? "+" : "\u2212"}
                    </div>
                  </td>
                ))}
              </tr>
              <tr>
                <td style={{ padding: "3px 5px", fontWeight: 600, background: "#F8FAFB", fontSize: 12 }}>Mucosal Recession — MR (mm)</td>
                {SITES.map((_, i) => (
                  <td key={i} style={{ padding: 1, textAlign: "center" }}>
                    <select value={nv.mr[i]} onChange={(e) => { const arr = [...nv.mr]; arr[i] = e.target.value; setNv((p) => ({ ...p, mr: arr })); }}
                      style={{ width: 38, padding: "3px 0", textAlign: "center", borderRadius: 3, fontSize: 13, fontWeight: 700, border: `1px solid ${C.b}`, color: parseInt(nv.mr[i]) > 0 ? C.d : C.t }}>
                      <option value="">—</option>
                      {[-3, -2, -1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => <option key={v} value={v}>{v > 0 ? "+" + v : v}</option>)}
                    </select>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>

        <div style={{ fontSize: 12, fontWeight: 700, color: C.p, marginBottom: 4, borderBottom: `1px solid ${C.b}`, paddingBottom: 2 }}>PERI-IMPLANT BONE LOSS (PBL)</div>
        <div style={{ display: "flex", gap: 8, marginBottom: 10, alignItems: "end" }}>
          <div>
            <label style={{ fontSize: 11, fontWeight: 700, color: "#8B4513" }}>Mesial (mm)</label>
            <select value={nv.blM} onChange={(e) => setNv((p) => ({ ...p, blM: e.target.value }))}
              style={{ width: 70, padding: "5px 4px", borderRadius: 5, border: `1.5px solid ${parseFloat(nv.blM) >= 3 ? C.d : C.b}`, fontSize: 14, fontWeight: 700, background: parseFloat(nv.blM) >= 3 ? C.dL : "#FFF", color: parseFloat(nv.blM) >= 3 ? C.d : C.t, display: "block", marginTop: 2 }}>
              <option value="">—</option>
              {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => <option key={v} value={v}>{v}</option>)}
            </select>
          </div>
          <div>
            <label style={{ fontSize: 11, fontWeight: 700, color: "#8B4513" }}>Distal (mm)</label>
            <select value={nv.blD} onChange={(e) => setNv((p) => ({ ...p, blD: e.target.value }))}
              style={{ width: 70, padding: "5px 4px", borderRadius: 5, border: `1.5px solid ${parseFloat(nv.blD) >= 3 ? C.d : C.b}`, fontSize: 14, fontWeight: 700, background: parseFloat(nv.blD) >= 3 ? C.dL : "#FFF", color: parseFloat(nv.blD) >= 3 ? C.d : C.t, display: "block", marginTop: 2 }}>
              <option value="">—</option>
              {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => <option key={v} value={v}>{v}</option>)}
            </select>
          </div>
          <span style={{ fontSize: 11, color: "#8B4513", paddingBottom: 6 }}>Periapical Rx</span>
        </div>

        <div style={{ display: "flex", gap: 5, alignItems: "end" }}>
          <div style={{ flex: 1 }}>
            <label style={{ fontSize: 12, fontWeight: 600, color: C.tm }}>Notes</label>
            <input value={nv.notes} onChange={(e) => setNv((p) => ({ ...p, notes: e.target.value }))} placeholder="Optional..."
              style={{ width: "100%", padding: "4px 5px", borderRadius: 4, border: `1px solid ${C.b}`, fontSize: 12, boxSizing: "border-box" }} />
          </div>
          <button onClick={addVisit} style={{ padding: "5px 16px", background: C.a, color: "#FFF", border: "none", borderRadius: 5, fontWeight: 700, cursor: "pointer", fontSize: 12, whiteSpace: "nowrap" }}>
            + Add Visit
          </button>
        </div>
      </div>

      {/* VISITS TABLE */}
      {vs.length > 0 && (() => {
        const bl = vs[0]; // baseline
        const blPd = Array.isArray(bl.pd) ? bl.pd : [0, 0, 0, 0, 0, 0];
        const blPdMax = Math.max(...blPd);
        return (
        <div className="print-hide" style={{ overflowX: "auto", marginBottom: 10 }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12, minWidth: 600 }}>
            <thead>
              <tr style={{ background: C.hd, color: "#FFF" }}>
                <th rowSpan={2} style={{ padding: "3px 4px", fontSize: 12 }}>Visit</th>
                <th rowSpan={2} style={{ padding: "3px 4px", fontSize: 12 }}>Date</th>
                <th colSpan={6} style={{ padding: "2px 2px", fontSize: 12, borderBottom: "1px solid rgba(255,255,255,0.3)" }}>PD (mm)</th>
                <th colSpan={6} style={{ padding: "2px 2px", fontSize: 12, borderBottom: "1px solid rgba(255,255,255,0.3)" }}>BoP</th>
                <th colSpan={6} style={{ padding: "2px 2px", fontSize: 12, borderBottom: "1px solid rgba(255,255,255,0.3)" }}>SoP</th>
                <th colSpan={6} style={{ padding: "2px 2px", fontSize: 12, borderBottom: "1px solid rgba(255,255,255,0.3)" }}>MR (mm)</th>
                <th colSpan={2} style={{ padding: "2px 2px", fontSize: 12, borderBottom: "1px solid rgba(255,255,255,0.3)" }}>BL (mm)</th>
                <th rowSpan={2} style={{ padding: "3px 4px", fontSize: 12 }}>{"\u0394"}</th>
                <th rowSpan={2} style={{ padding: "3px 4px", fontSize: 12 }}>Notes</th>
                <th rowSpan={2} style={{ padding: "3px 4px", fontSize: 12 }}></th>
              </tr>
              <tr style={{ background: C.hd, color: "#FFF" }}>
                {SITES.map((s) => <th key={"pd" + s} style={{ padding: "1px 2px", fontSize: 12 }}>{s}</th>)}
                {SITES.map((s) => <th key={"bp" + s} style={{ padding: "1px 2px", fontSize: 12 }}>{s}</th>)}
                {SITES.map((s) => <th key={"sp" + s} style={{ padding: "1px 2px", fontSize: 12 }}>{s}</th>)}
                {SITES.map((s) => <th key={"mr" + s} style={{ padding: "1px 2px", fontSize: 12 }}>{s}</th>)}
                <th style={{ padding: "1px 2px", fontSize: 12 }}>M</th>
                <th style={{ padding: "1px 2px", fontSize: 12 }}>D</th>
              </tr>
            </thead>
            <tbody>
              {vs.map((v, i) => {
                const pdMax = v.pdMax || (Array.isArray(v.pd) ? Math.max(...v.pd) : v.pd) || 0;
                const bopCount = v.bopCount || (Array.isArray(v.bop) ? v.bop.filter((b) => b).length : 0) || 0;
                const blMax = v.blMax || Math.max(v.blM || 0, v.blD || 0) || 0;
                const isBaseline = !!v.isBaseline;
                const visitNum = isBaseline ? 0 : (hasBaseline ? i : i + 1);
                const alert = pdMax >= 6 && bopCount >= 1 && blMax >= 3;
                const dPdMax = isBaseline ? 0 : pdMax - blPdMax;
                const dBlM = isBaseline ? 0 : (v.blM || 0) - (bl.blM || 0);
                const dBlD = isBaseline ? 0 : (v.blD || 0) - (bl.blD || 0);
                const dMax = Math.max(Math.abs(dPdMax), Math.abs(dBlM), Math.abs(dBlD));
                const rowBg = isBaseline ? "#E8F0FE" : alert ? C.dL : i % 2 === 0 ? "#FAFCFD" : "#FFF";
                return (
                  <tr key={i} style={{ background: rowBg, borderBottom: isBaseline ? `2px solid ${C.p}` : "none" }}>
                    <td style={{ padding: "2px 4px", textAlign: "center", fontSize: 11, fontWeight: 800, color: isBaseline ? C.p : C.t, whiteSpace: "nowrap" }}>
                      {isBaseline ? "\u{1F4CC} Baseline" : "Visit " + visitNum}
                    </td>
                    <td style={{ padding: "2px 3px", textAlign: "center", fontSize: 12, fontWeight: 600 }}>{v.dt}</td>
                    {(Array.isArray(v.pd) ? v.pd : [v.pd, 0, 0, 0, 0, 0]).map((val, j) => {
                      const delta = isBaseline ? 0 : val - (blPd[j] || 0);
                      return (
                        <td key={"pd" + j} style={{ padding: "1px 2px", textAlign: "center", fontWeight: 700, fontSize: 12, color: val >= 6 ? C.d : C.t }}>
                          {val}{!isBaseline && delta !== 0 ? <span style={{ fontSize: 9, color: delta > 0 ? C.d : C.a, marginLeft: 1 }}>{delta > 0 ? "\u2191" : "\u2193"}</span> : null}
                        </td>
                      );
                    })}
                    {(Array.isArray(v.bop) ? v.bop : [false, false, false, false, false, false]).map((val, j) => (
                      <td key={"bp" + j} style={{ padding: "1px 2px", textAlign: "center", fontSize: 12, color: val ? C.d : C.tm }}>{val ? "+" : "\u2212"}</td>
                    ))}
                    {(Array.isArray(v.sop) ? v.sop : [false, false, false, false, false, false]).map((val, j) => (
                      <td key={"sp" + j} style={{ padding: "1px 2px", textAlign: "center", fontSize: 12, color: val ? C.w : C.tm }}>{val ? "+" : "\u2212"}</td>
                    ))}
                    {(Array.isArray(v.mr) ? v.mr : [0, 0, 0, 0, 0, 0]).map((val, j) => (
                      <td key={"mr" + j} style={{ padding: "1px 2px", textAlign: "center", fontSize: 12, fontWeight: 600, color: val > 0 ? C.d : C.t }}>{val || 0}</td>
                    ))}
                    <td style={{ padding: "1px 2px", textAlign: "center", fontWeight: 700, fontSize: 12, color: (v.blM || 0) >= 3 ? C.d : C.t }}>
                      {v.blM || 0}{!isBaseline && dBlM !== 0 ? <span style={{ fontSize: 9, color: dBlM > 0 ? C.d : C.a, marginLeft: 1 }}>{dBlM > 0 ? "\u2191" : "\u2193"}</span> : null}
                    </td>
                    <td style={{ padding: "1px 2px", textAlign: "center", fontWeight: 700, fontSize: 12, color: (v.blD || 0) >= 3 ? C.d : C.t }}>
                      {v.blD || 0}{!isBaseline && dBlD !== 0 ? <span style={{ fontSize: 9, color: dBlD > 0 ? C.d : C.a, marginLeft: 1 }}>{dBlD > 0 ? "\u2191" : "\u2193"}</span> : null}
                    </td>
                    <td style={{ padding: "1px 2px", textAlign: "center", fontSize: 11, fontWeight: 700, color: isBaseline ? C.p : dMax > 0 ? C.d : dMax < 0 ? C.a : C.tm }}>
                      {isBaseline ? "REF" : dPdMax === 0 && dBlM === 0 && dBlD === 0 ? "=" : (dPdMax > 0 || dBlM > 0 || dBlD > 0 ? "\u2191" : "\u2193")}
                    </td>
                    <td style={{ padding: "1px 2px", textAlign: "center", fontSize: 12, color: C.tm }}>{v.notes || "\u2014"}</td>
                    <td style={{ padding: "1px 2px", textAlign: "center" }}>{alert ? <Bdg color="#FFF" bg={C.d}>{"\u26A0"}</Bdg> : <Bdg color={C.a} bg={C.aL}>{"\u2713"}</Bdg>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        );
      })()}

      {vs.length === 0 && <div className="print-hide"><Alrt type="info">No visits recorded for implant #{selImp}. Add a monitoring visit above.</Alrt></div>}

      {/* CHARTS */}
      {vs.length > 0 && (() => {
        const colors = ["#0F5B8C", "#00A67E", "#F0AD4E", "#DC3545"];
        const lastV = vs.slice(-4);
        const cx2 = 100, cy2 = 95, maxR2 = 70;
        const gP = (a, val) => radarPoint(cx2, cy2, maxR2, a, val);
        return (
          <div className="print-hide" style={{ display: "grid", gridTemplateColumns: "1fr", gap: 10, marginBottom: 10 }}>
            {/* RADAR CHART */}
            <div style={{ background: "#F8FAFB", borderRadius: 8, padding: 10 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: C.tm, marginBottom: 4 }}>PD 6-SITE RADAR — Last {lastV.length} visits</div>
              <div style={{ maxWidth: 280, margin: "0 auto" }}>
                <svg viewBox="0 0 200 195" style={{ width: "100%", display: "block" }}>
                  {[2, 4, 6, 8, 10].map((v) => <circle key={v} cx={cx2} cy={cy2} r={(v / 10) * maxR2} fill="none" stroke={v === 6 ? "#DC354540" : "#E2E8F0"} strokeWidth={v === 6 ? 1 : 0.5} strokeDasharray={v === 6 ? "3" : ""} />)}
                  {[2, 4, 6, 8, 10].map((v) => <text key={v} x={cx2 + 2} y={cy2 - (v / 10) * maxR2 + 3} fontSize="5" fill="#999">{v}</text>)}
                  {radarAngles.map((a, i) => <line key={i} x1={cx2} y1={cy2} x2={gP(a, 10)[0]} y2={gP(a, 10)[1]} stroke="#E2E8F0" strokeWidth="0.4" />)}
                  {SITES.map((s, i) => { const [lx, ly] = gP(radarAngles[i], 11.8); return <text key={s} x={lx} y={ly + 1} textAnchor="middle" fontSize="6" fontWeight="700" fill="#556">{s}</text>; })}
                  {lastV.map((v, vi) => {
                    const pd = Array.isArray(v.pd) ? v.pd : [v.pd || 0, 0, 0, 0, 0, 0];
                    const bp = Array.isArray(v.bop) ? v.bop : [];
                    const pts = pd.map((val, i) => gP(radarAngles[i], val));
                    const col = colors[vi % colors.length];
                    return (<g key={vi}>
                      <polygon points={pts.map((p) => p.join(",")).join(" ")} fill={col} fillOpacity="0.08" stroke={col} strokeWidth="1.2" />
                      {pts.map(([px, py], i) => <circle key={i} cx={px} cy={py} r={bp[i] ? 3.5 : 2.5} fill={pd[i] >= 6 ? "#DC3545" : bp[i] ? "#F0AD4E" : col} stroke="#FFF" strokeWidth="0.6" />)}
                    </g>);
                  })}
                  <circle cx={cx2} cy={cy2} r="5" fill="#A0A8B0" stroke="#888" strokeWidth="0.5" />
                </svg>
              </div>
              <div style={{ display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap", marginTop: 4 }}>
                {lastV.map((v, i) => { const vIdx = vs.indexOf(v); return (<div key={i} style={{ fontSize: 12, display: "flex", alignItems: "center", gap: 3 }}><span style={{ width: 10, height: 3, background: colors[i % colors.length], display: "inline-block", borderRadius: 1 }} />{v.isBaseline ? "BL" : "V" + (hasBaseline ? vIdx : vIdx + 1)} {v.dt} (max:{Array.isArray(v.pd) ? Math.max(...v.pd) : v.pd || 0}mm)</div>); })}
              </div>
            </div>

            {/* 3D VIEWER TOGGLE */}
            <div style={{ textAlign: "center", marginBottom: 8 }}>
              <button onClick={() => setShow3D((p) => !p)}
                style={{ padding: "6px 18px", borderRadius: 6, border: `1px solid ${C.p}`, background: show3D ? C.p : "#F0F7FF", color: show3D ? "#FFF" : C.p, fontWeight: 700, fontSize: 12, cursor: "pointer" }}>
                {show3D ? "\u2715 Close 3D" : "\u{1F4A0} 3D Probing View"}
              </button>
            </div>
            {show3D && <Viewer3D visits={vs} sites={SITES} mrData={probData.mr || ["","","","","",""]} hasBaseline={hasBaseline} />}

            {/* TREND CHART — Chart.js Bar */}
            <div style={{ background: "#F8FAFB", borderRadius: 8, padding: 10 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: C.tm, marginBottom: 4 }}>CLINICAL TREND — Implant #{selImp}</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginBottom: 6, fontSize: 11, color: C.tm }}>
                <span style={{ display: "flex", alignItems: "center", gap: 3 }}><span style={{ width: 10, height: 10, borderRadius: 2, background: "#185FA5", display: "inline-block" }} />PD max (mm)</span>
                <span style={{ display: "flex", alignItems: "center", gap: 3 }}><span style={{ width: 10, height: 10, borderRadius: 2, background: "#8B4513", display: "inline-block" }} />BL Mesial (mm)</span>
                <span style={{ display: "flex", alignItems: "center", gap: 3 }}><span style={{ width: 10, height: 10, borderRadius: 2, background: "#C4956A", display: "inline-block" }} />BL Distal (mm)</span>
                <span style={{ display: "flex", alignItems: "center", gap: 3 }}><span style={{ width: 10, height: 10, borderRadius: 2, background: "#E24B4A", display: "inline-block" }} />BoP (count/6)</span>
              </div>
              <TrendBarChart visits={vs} hasBaseline={hasBaseline} />
            </div>
          </div>
        );
      })()}

      {/* EXPORT BUTTONS */}
      <div className="no-print" style={{ fontSize: 12, fontWeight: 700, color: C.tm, marginBottom: 4, marginTop: 10 }}>EXPORT</div>
      <div className="no-print" style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
        <button onClick={() => triggerExport("CSV")} style={{ padding: "6px 14px", borderRadius: 5, border: `1px solid ${C.p}`, background: "#FFF", color: C.p, fontWeight: 700, fontSize: 12, cursor: "pointer" }}>{"\u2193"} CSV</button>
        <button onClick={() => triggerExport("JSON")} style={{ padding: "6px 14px", borderRadius: 5, border: `1px solid ${C.p}`, background: "#FFF", color: C.p, fontWeight: 700, fontSize: 12, cursor: "pointer" }}>{"\u2193"} JSON</button>
        <button onClick={() => triggerExport("REDCap CSV")} style={{ padding: "6px 14px", borderRadius: 5, border: `1px solid ${C.p}`, background: "#FFF", color: C.p, fontWeight: 700, fontSize: 12, cursor: "pointer" }}>{"\u2193"} REDCap</button>
        <button onClick={() => setShowRpt(true)} style={{ padding: "6px 14px", borderRadius: 5, border: `1px solid ${C.hd}`, background: C.hd, color: "#FFF", fontWeight: 700, fontSize: 12, cursor: "pointer" }}>{"\u{1F4CB}"} Clinical Report</button>
      </div>
      </>)}

      {/* INLINE REPORT */}
      {showRpt && (() => {
        const rptGP = (a, val) => radarPoint(70, 65, 50, a, val);
        const sty = { section: { fontSize: 15, fontWeight: 800, color: C.hd, marginBottom: 6, marginTop: 14, borderBottom: `2px solid ${C.hd}`, paddingBottom: 3 }, card: { padding: 8, background: "#FAFCFD", borderRadius: 6, border: `1px solid ${C.b}`, borderLeft: `4px solid ${C.p}`, marginBottom: 6 }, grid: { display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 3, fontSize: 12 }, cell: { padding: "3px 6px", background: "#F0F4F8", borderRadius: 3 }, lbl: { fontSize: 11, color: C.tm, fontWeight: 600 } };
        const txMap = { Ia: "CAF or tunnel + CTG", Ib: "Combined prosthetic-surgical", IIa: "No crown removal, CAF + CTG", IIb: "Combined prosthetic-surgical", IIc: "Soft tissue augmentation", IIIa: "Crown removal, CAF + CTG", IIIb: "Combined prosthetic-surgical", IIIc: "Soft tissue augmentation", IVa: "Combined prosthetic-surgical", IVb: "Soft tissue augmentation", IVc: "Implant removal" };
        const clsDesc = { I: "Margin at correct position; color visible through mucosa", II: "Soft tissue margin apical to ideal; crown profile palatal", III: "Margin apical; crown facial; head inside line", IV: "Margin apical; crown facial; head outside (buccal)" };
        const subDesc = { a: "Both papillae \u22653mm coronal", b: "At least one papilla 1-3mm coronal", c: "At least one papilla <1mm coronal" };
        return (
          <div style={{ marginTop: 10, background: "#FFF", borderRadius: 10, border: `2px solid ${C.hd}`, overflow: "hidden", fontSize: 13, color: "#2D3748" }}>
            {/* Header */}
            <div style={{ background: `linear-gradient(135deg, ${C.hd} 0%, #0F5B8C 100%)`, padding: "16px 20px", color: "#FFF" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div>
                  <div style={{ fontSize: 25, fontWeight: 900 }}>ImplantChart{"\u2122"}</div>
                  <div style={{ fontSize: 14, opacity: 0.8 }}>Peri-Implant Clinical Report</div>
                </div>
                <div style={{ textAlign: "right" }}>
                  <div style={{ fontSize: 11 }}>Generated: {new Date().toLocaleDateString()}</div>
                  <div style={{ fontSize: 10, opacity: 0.6 }}>Villa-Campos O. — USP — EFP 2026</div>
                </div>
              </div>
            </div>
            <div style={{ padding: 16 }}>
              {/* 1. PATIENT */}
              <div style={{ display: "flex", gap: 12, marginBottom: 12, padding: 12, background: "#F0F7FF", borderRadius: 8, border: "1px solid #D0E0F0" }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 17, fontWeight: 800, color: C.hd, marginBottom: 4 }}>{pat.firstName} {pat.lastName}</div>
                  <div style={sty.grid}>
                    {[["ID", pat.id], ["DOB", pat.dob], ["Exam", pat.examType], ["Date", pat.date], ["Clinician", pat.clinician]].filter(([, v]) => v).map(([k, v]) => <div key={k} style={sty.cell}><span style={sty.lbl}>{k}</span><br /><b>{v}</b></div>)}
                  </div>
                </div>
                <div style={{ width: 70, textAlign: "center" }}>
                  <div style={{ width: 55, height: 55, borderRadius: "50%", margin: "0 auto", background: riskRes.bg, border: `3px solid ${riskRes.c}`, display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <div style={{ fontSize: 12, fontWeight: 900, color: riskRes.c }}>{riskRes.l}</div>
                  </div>
                  <div style={{ fontSize: 10, color: C.tm, marginTop: 2 }}>Risk Level</div>
                </div>
              </div>

              {/* 2. IMPLANT REGISTRY */}
              <div style={sty.section}>Implant Registry ({Object.keys(imp).length})</div>
              {Object.entries(imp).map(([p, im]) => (
                <div key={p} style={sty.card}>
                  <div style={{ fontWeight: 800, color: C.p, fontSize: 13 }}>#{p} — {im.brand} {im.system}</div>
                  <div style={{ ...sty.grid, marginTop: 4 }}>
                    {[["Diameter", im.diameter ? im.diameter + "mm" : ""], ["Length", im.length ? im.length + "mm" : ""], ["Surface", im.surface], ["Connection", im.connection], ["Placement", im.placementTiming], ["Loading", im.loadingTiming], ["Placed", im.date], ["Prosthesis", im.prosthType], ["Retention", im.retention], ["Abutment Type", im.abutmentType], ["Abutment Mat.", im.abutmentMat], ["Soft Tissue Graft", im.softGraftProduct || im.softGraftType || im.softGraft || ""], ["Bone Graft", im.boneGraftProduct || im.boneGraftType || im.boneGraft || ""]].filter(([, v]) => v && v.trim()).map(([k, v]) => <div key={k} style={sty.cell}><span style={sty.lbl}>{k}</span><br /><b>{v}</b></div>)}
                  </div>
                </div>
              ))}

              {/* 3. CLINICAL PARAMETERS */}
              <div style={sty.section}>Clinical Parameters — Baseline</div>
              {Object.entries(pb).filter(([, v]) => v.pd && v.pd.some((x) => x)).map(([pos, d]) => {
                const pdArr = d.pd || []; const bopArr = d.bop || []; const sopArr = d.sop || []; const mrArr = d.mr || [];
                const pdMax = Math.max(...pdArr.map((v) => parseInt(v) || 0));
                const bopC = bopArr.filter((b) => b).length;
                const blMx = Math.max(parseFloat(d.blM) || 0, parseFloat(d.blD) || 0);
                const dxR = bopC >= 1 && pdMax >= 6 && blMx >= 3 ? "PERI-IMPLANTITIS" : bopC >= 1 ? "MUCOSITIS" : "HEALTHY";
                const dxCol = dxR === "PERI-IMPLANTITIS" ? C.d : dxR === "MUCOSITIS" ? "#D4850A" : C.a;
                return (
                  <div key={pos} style={sty.card}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span style={{ fontWeight: 800, color: C.p, fontSize: 12 }}>#{pos} — {(imp[pos] || {}).brand} {(imp[pos] || {}).system}</span>
                      <span style={{ padding: "2px 8px", borderRadius: 10, fontSize: 11, fontWeight: 800, background: dxCol, color: "#FFF" }}>{dxR} (Baseline)</span>
                    </div>
                    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 10, marginTop: 4 }}>
                      <thead><tr style={{ background: C.hd, color: "#FFF" }}><th style={{ padding: "2px 4px" }}></th>{SITES.map((s) => <th key={s} style={{ padding: "2px 3px" }}>{s}</th>)}</tr></thead>
                      <tbody>
                        <tr><td style={{ padding: "2px 4px", fontWeight: 600, background: "#F8FAFB" }}>PD (mm)</td>{pdArr.map((v, i) => <td key={i} style={{ padding: "1px 3px", textAlign: "center", fontWeight: 700, color: parseInt(v) >= 6 ? "#DC3545" : "#2D3748" }}>{v || "\u2014"}</td>)}</tr>
                        <tr><td style={{ padding: "2px 4px", fontWeight: 600, background: "#F8FAFB" }}>BoP</td>{bopArr.map((v, i) => <td key={i} style={{ padding: "1px 3px", textAlign: "center", color: v ? "#DC3545" : "#2D3748" }}>{v ? "+" : "\u2212"}</td>)}</tr>
                        <tr><td style={{ padding: "2px 4px", fontWeight: 600, background: "#F8FAFB" }}>SoP</td>{sopArr.map((v, i) => <td key={i} style={{ padding: "1px 3px", textAlign: "center", color: v ? "#F0AD4E" : "#2D3748" }}>{v ? "+" : "\u2212"}</td>)}</tr>
                        <tr><td style={{ padding: "2px 4px", fontWeight: 600, background: "#F8FAFB" }}>MR (mm)</td>{mrArr.map((v, i) => <td key={i} style={{ padding: "1px 3px", textAlign: "center", color: parseInt(v) > 0 ? "#DC3545" : "#2D3748" }}>{v || "\u2014"}</td>)}</tr>
                      </tbody></table>
                    <div style={{ display: "flex", gap: 8, marginTop: 4, fontSize: 10 }}>
                      <span style={{ fontWeight: 700, color: "#8B4513" }}>BL M: {d.blM || 0}mm</span>
                      <span style={{ fontWeight: 700, color: "#8B4513" }}>BL D: {d.blD || 0}mm</span>
                    </div>
                    {dxR !== "HEALTHY" && (
                      <div style={{ marginTop: 4, padding: "4px 8px", borderRadius: 4, background: dxR === "PERI-IMPLANTITIS" ? "#FEE2E2" : "#FFF8E1", border: `1px solid ${dxCol}`, fontSize: 10 }}>
                        <span style={{ fontWeight: 700, color: dxCol }}>Tx: </span>
                        <span style={{ color: C.t }}>Debridement + OHI</span>
                        {dxR === "PERI-IMPLANTITIS" && <span style={{ color: C.t }}> + Surgery</span>}
                      </div>
                    )}
                  </div>);
              })}

              {/* 4. BONE DEFECTS */}
              {Object.entries(df).filter(([, v]) => v.sc).length > 0 && <>
                <div style={sty.section}>Bone Defect Classification (Schwarz/Monje 2019)</div>
                {Object.entries(df).filter(([, v]) => v.sc).map(([pos, d]) => (
                  <div key={pos} style={{ ...sty.card, borderLeftColor: d.sc === "Healthy" ? C.a : d.sv === "A" ? C.d : C.w }}>
                    <span style={{ fontWeight: 800, color: C.p }}>#{pos}</span>
                    <span style={{ marginLeft: 8, fontWeight: 700, color: d.sc === "Healthy" ? C.a : C.t }}>
                      {d.sc === "Healthy" ? "\u2713 Healthy" : d.sc === "N/A" ? "Pending" : `Class ${d.sc}`}
                    </span>
                    {d.sv && <span style={{ marginLeft: 6, padding: "1px 6px", borderRadius: 8, fontSize: 11, fontWeight: 700, background: d.sv === "A" ? C.dL : d.sv === "M" ? C.wL : C.aL, color: d.sv === "A" ? C.d : d.sv === "M" ? "#8B6914" : C.a }}>Grade {d.sv}</span>}
                  </div>
                ))}
              </>}

              {/* 5. PSTD */}
              {Object.entries(pstd).filter(([, v]) => v.cls).length > 0 && (<>
                <div style={sty.section}>PSTD Classification (Zucchelli et al. 2019)</div>
                {Object.entries(pstd).filter(([, v]) => v.cls).map(([pos, d]) => {
                  const txP = d.cls && d.sub ? txMap[d.cls + d.sub] : null;
                  const isRemoval = d.cls === "IV" && d.sub === "c";
                  return (
                    <div key={pos} style={{ ...sty.card, borderLeftColor: isRemoval ? C.d : d.cls === "Healthy" ? C.a : C.p }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <span style={{ fontWeight: 800, color: C.p, fontSize: 12 }}>#{pos} — {(imp[pos] || {}).brand} {(imp[pos] || {}).system}</span>
                        {d.cls !== "Healthy" && d.cls !== "N/A" && <span style={{ padding: "2px 10px", borderRadius: 10, fontSize: 11, fontWeight: 800, background: isRemoval ? C.dL : C.pL, color: isRemoval ? C.d : C.p }}>Class {d.cls}{d.sub || ""}</span>}
                      </div>
                      {d.cls === "Healthy" ? (
                        <div style={{ fontSize: 11, color: C.a, fontWeight: 700, marginTop: 3 }}>{"\u2713"} No PSTD detected</div>
                      ) : d.cls === "N/A" ? (
                        <div style={{ fontSize: 11, color: C.w, fontWeight: 700, marginTop: 3 }}>Pending evaluation</div>
                      ) : (<>
                        <div style={{ fontSize: 10, color: C.tm, marginTop: 4 }}>{clsDesc[d.cls] || ""}</div>
                        {d.sub && <div style={{ fontSize: 10, color: C.tm, marginTop: 1 }}>Subclass {d.sub}: {subDesc[d.sub] || ""}</div>}
                        {txP && <div style={{ marginTop: 4, padding: "4px 8px", borderRadius: 4, background: isRemoval ? "#FEE2E2" : "#F0F7FF", border: `1px solid ${isRemoval ? C.d : "#D0E0F0"}` }}>
                          <span style={{ fontSize: 10, fontWeight: 700, color: isRemoval ? C.d : C.p }}>Tx: </span>
                          <span style={{ fontSize: 10, fontWeight: 600, color: isRemoval ? C.d : C.t }}>{txP}</span>
                        </div>}
                      </>)}
                    </div>);
                })}
              </>)}

              {/* 6. RISK ASSESSMENT */}
              <div style={sty.section}>Risk Factor Assessment (WW2017 / AO-AAP 2024)</div>
              <div style={{ display: "flex", gap: 10, marginBottom: 8 }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: C.p, marginBottom: 3, borderBottom: `1px solid ${C.b}`, paddingBottom: 2 }}>Behavioral, Systemic & Patient-Related</div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 3 }}>
                    {[["Hx Periodontitis", risk.histPerio], ["Stage", risk.stage], ["Grade", risk.grade], ["Smoking", risk.smoking], ["HbA1c", risk.hba1c], ["BMI", risk.bmi], ["Alcohol", risk.alcohol], ["Depression", risk.depression], ["SPT Compliance", risk.comp]].filter(([, v]) => v).map(([k, v]) => {
                      const isHigh = (k === "Smoking" && v !== "No") || v === "\u22657% (Uncontrolled)" || v === ">30 (Obese/MetS)" || v === "None" || (k === "Hx Periodontitis" && v === "Yes") || v === "Excessive";
                      const isMod = v === "Irregular/Casual" || v === "25-30 (Overweight)" || v === "<7% (Controlled)" || v === "6 months";
                      return (<div key={k} style={sty.cell}><span style={sty.lbl}>{k}</span><br /><b style={{ color: isHigh ? C.d : isMod ? C.w : C.a }}>{v}</b></div>);
                    })}
                  </div>
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: C.p, marginBottom: 3, borderBottom: `1px solid ${C.b}`, paddingBottom: 2 }}>Local Factors & Prosthetic Design</div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 3 }}>
                    {[["Implant Position", risk.implantPos], ["Keratinized Mucosa", risk.kmStatus], ["Mucosal Thickness", risk.mucosaThk], ["Abutment Height", risk.abutHeight], ["Emergence Angle", risk.emergAngle], ["Platform", risk.platformMatch], ["Submucosal Cement", risk.cement], ["Buccal Bone", risk.buccalBone], ["Placement", risk.placement]].filter(([, v]) => v).map(([k, v]) => {
                      const isHigh = v === "Buccal" || v === "Yes" || v === "<2mm" || v === ">30\u00B0 (Convex)";
                      return (<div key={k} style={sty.cell}><span style={sty.lbl}>{k}</span><br /><b style={{ color: isHigh ? C.d : C.t }}>{v}</b></div>);
                    })}
                  </div>
                </div>
              </div>
              <div style={{ padding: "8px 12px", borderRadius: 8, background: riskRes.bg, border: `2px solid ${riskRes.c}`, display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                <div style={{ width: 45, height: 45, borderRadius: "50%", background: "#FFF", border: `3px solid ${riskRes.c}`, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                  <div style={{ fontSize: 12, fontWeight: 900, color: riskRes.c }}>{riskRes.l}</div>
                </div>
                <div>
                  <div style={{ fontSize: 14, fontWeight: 900, color: riskRes.c }}>Composite Risk: {riskRes.l}</div>
                  <div style={{ fontSize: 10, color: C.tm }}>{riskRes.l === "HIGH" ? "\u22652 high-risk factors — Intensive monitoring" : riskRes.l === "MODERATE" ? "\u22652 moderate or 1 high — Regular SPT" : "All low risk — Standard maintenance"}</div>
                </div>
              </div>

              {/* 7. MONITORING */}
              <div style={sty.section}>Monitoring History</div>
              {Object.keys(imp).map((pos) => {
                const probD = pb[pos] || {};
                const hasBL = probD.pd && probD.pd.some((x) => x);
                const rawVl = visits[pos] || [];
                if (!hasBL && !rawVl.length) return null;
                const blVisit = hasBL ? { dt: pat.date || "", pd: (probD.pd || []).map((v) => parseFloat(v) || 0), bop: probD.bop || [], sop: probD.sop || [], mr: (probD.mr || []).map((v) => parseFloat(v) || 0), blM: parseFloat(probD.blM) || 0, blD: parseFloat(probD.blD) || 0, isBaseline: true, notes: "Baseline" } : null;
                const vl = blVisit ? [blVisit, ...rawVl] : rawVl;
                const lastV = vl[vl.length - 1];
                const lastPd = Array.isArray(lastV.pd) ? lastV.pd : [0, 0, 0, 0, 0, 0];
                const lastBop = Array.isArray(lastV.bop) ? lastV.bop : [];
                return (
                  <div key={pos} style={{ ...sty.card, marginBottom: 10 }}>
                    <div style={{ fontWeight: 800, fontSize: 13, color: C.p, marginBottom: 4 }}>#{pos} — {(imp[pos] || {}).brand} {(imp[pos] || {}).system} ({hasBL ? "Baseline + " : ""}{rawVl.length} visit{rawVl.length !== 1 ? "s" : ""})</div>
                    <div style={{ display: "flex", gap: 8, marginBottom: 6 }}>
                      <svg viewBox="0 0 140 135" style={{ width: 110, flexShrink: 0 }}>
                        {[2, 4, 6, 8, 10].map((v) => <circle key={v} cx={70} cy={65} r={(v / 10) * 50} fill="none" stroke={v === 6 ? "#DC354530" : "#E8E8E8"} strokeWidth={v === 6 ? 0.8 : 0.3} />)}
                        {radarAngles.map((a, i) => <line key={i} x1={70} y1={65} x2={rptGP(a, 10)[0]} y2={rptGP(a, 10)[1]} stroke="#E8E8E8" strokeWidth="0.3" />)}
                        {SITES.map((s, i) => { const [lx, ly] = rptGP(radarAngles[i], 12); return <text key={s} x={lx} y={ly + 1} textAnchor="middle" fontSize="5" fontWeight="700" fill="#888">{s}</text>; })}
                        <polygon points={lastPd.map((val, i) => rptGP(radarAngles[i], val).join(",")).join(" ")} fill={C.p} fillOpacity="0.1" stroke={C.p} strokeWidth="1" />
                        {lastPd.map((val, i) => { const [px, py] = rptGP(radarAngles[i], val); return <circle key={i} cx={px} cy={py} r={lastBop[i] ? 3 : 2} fill={val >= 6 ? "#DC3545" : lastBop[i] ? "#F0AD4E" : C.p} stroke="#FFF" strokeWidth="0.5" />; })}
                        <circle cx={70} cy={65} r="3" fill="#A0A8B0" />
                        <text x={70} y={130} textAnchor="middle" fontSize="5" fill="#888">Last: {lastV.dt}</text>
                      </svg>
                      <div style={{ flex: 1, display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 3, alignContent: "start" }}>
                        {[["PD Max", Math.max(...lastPd) + "mm", Math.max(...lastPd) >= 6 ? C.d : C.a], ["BoP", lastBop.filter((b) => b).length + "/6", lastBop.filter((b) => b).length > 0 ? C.d : C.a], ["BL M", (lastV.blM || 0) + "mm", (lastV.blM || 0) >= 3 ? C.d : C.a], ["BL D", (lastV.blD || 0) + "mm", (lastV.blD || 0) >= 3 ? C.d : C.a], ["Total", vl.length, C.p]].map(([k, v, col]) => (
                          <div key={k} style={{ padding: "3px 4px", borderRadius: 4, background: "#F8FAFB", textAlign: "center" }}>
                            <div style={{ fontSize: 10, color: C.tm }}>{k}</div>
                            <div style={{ fontSize: 13, fontWeight: 800, color: col }}>{v}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 10 }}>
                      <thead><tr style={{ background: C.hd, color: "#FFF" }}>
                        <th style={{ padding: "2px 4px" }}>Visit</th><th style={{ padding: "2px 4px" }}>Date</th>
                        {SITES.map((s) => <th key={s} style={{ padding: "1px 2px" }}>{s}</th>)}
                        <th style={{ padding: "1px 3px" }}>BoP</th><th style={{ padding: "1px 3px" }}>BL M</th><th style={{ padding: "1px 3px" }}>BL D</th><th></th>
                      </tr></thead>
                      <tbody>{vl.map((v, vi) => {
                        const pdA = Array.isArray(v.pd) ? v.pd : [0, 0, 0, 0, 0, 0];
                        const bC = (Array.isArray(v.bop) ? v.bop : []).filter((b) => b).length;
                        const al2 = Math.max(...pdA) >= 6 && bC >= 1 && Math.max(v.blM || 0, v.blD || 0) >= 3;
                        const isBL = !!v.isBaseline;
                        return (<tr key={vi} style={{ background: isBL ? "#E8F0FE" : al2 ? "#FEE2E2" : vi % 2 === 0 ? "#FAFCFD" : "#FFF", borderBottom: isBL ? "2px solid #0F5B8C" : "none" }}>
                          <td style={{ padding: "2px 4px", fontWeight: 800, fontSize: 9, color: isBL ? "#0F5B8C" : "#2D3748", whiteSpace: "nowrap" }}>{isBL ? "Baseline" : "Visit " + (hasBL ? vi : vi + 1)}</td>
                          <td style={{ padding: "2px 4px", fontWeight: 700 }}>{v.dt}</td>
                          {pdA.map((val, j) => <td key={j} style={{ padding: "1px 2px", textAlign: "center", fontWeight: 700, color: val >= 6 ? "#DC3545" : "#2D3748" }}>{val}</td>)}
                          <td style={{ padding: "1px 2px", textAlign: "center", fontWeight: 700, color: bC > 0 ? "#DC3545" : "#2D3748" }}>{bC}/6</td>
                          <td style={{ padding: "1px 2px", textAlign: "center", fontWeight: 700, color: (v.blM || 0) >= 3 ? "#DC3545" : "#2D3748" }}>{v.blM || 0}</td>
                          <td style={{ padding: "1px 2px", textAlign: "center", fontWeight: 700, color: (v.blD || 0) >= 3 ? "#DC3545" : "#2D3748" }}>{v.blD || 0}</td>
                          <td style={{ textAlign: "center", fontSize: 11 }}>{al2 ? "\u26A0" : "\u2713"}</td>
                        </tr>);
                      })}</tbody></table>
                    {/* Clinical Trend Bar Chart */}
                    <div style={{ marginTop: 8 }}>
                      <div style={{ fontSize: 11, fontWeight: 700, color: C.tm, marginBottom: 2 }}>Clinical Trend — #{pos}</div>
                      <TrendBarChart visits={vl} hasBaseline={hasBL} />
                    </div>
                  </div>);
              }).filter(Boolean)}
            </div>
            {/* Footer */}
            {/* Report action buttons */}
            <div className="no-print" style={{ padding: "10px 16px", display: "flex", justifyContent: "center", gap: 8 }}>
              <button onClick={() => window.print()}
                style={{ padding: "8px 20px", borderRadius: 6, border: "none", background: C.hd, color: "#FFF", fontWeight: 700, fontSize: 12, cursor: "pointer" }}>
                {"\u{1F5A8}"} Print / Save as PDF
              </button>
              <button onClick={() => setShowRpt(false)}
                style={{ padding: "8px 20px", borderRadius: 6, border: `1px solid ${C.d}`, background: "#FFF", color: C.d, fontWeight: 700, fontSize: 12, cursor: "pointer" }}>
                {"\u2715"} Close Report
              </button>
            </div>
            <div style={{ background: "#F0F4F8", padding: "10px 16px", borderTop: `2px solid ${C.hd}`, display: "flex", justifyContent: "space-between", fontSize: 10, color: C.tm }}>
              <span>ImplantChart v0.2 — Research Only</span>
              <span>{"\u00A9"} {new Date().getFullYear()} Villa-Campos O. — USP</span>
            </div>
          </div>
        );
      })()}
    </div>
  );
}


// === APP COMPONENT ===
export default function App() {
  const [tab, setTab] = useState(0);
  const [pat, setPat] = useState({ id: "", firstName: "", lastName: "", dob: "", date: new Date().toISOString().slice(0, 10), examType: "Follow-up", clinician: "" });
  const [imp, setImp] = useState({});
  const [pb, setPb] = useState({});
  const [df, setDf] = useState({});
  const [pstd, setPstd] = useState({});
  const [risk, setRisk] = useState({});
  const [visits, setVisits] = useState({});
  const [saved, setSaved] = useState([]);
  const [msg, setMsg] = useState(null);
  const [listOpen, setListOpen] = useState(false);
  const [pSearch, setPSearch] = useState("");
  const [showPL, setShowPL] = useState(false);

  // Load saved patient list on mount
  useEffect(() => {
    (async () => {
      try {
        const raw = await storage.get("patients").then(r => r ? r.value : null);
        if (raw) setSaved(JSON.parse(raw));
      } catch (e) { /* no saved list yet */ }
    })();
  }, []);

  const flash = (t, type = "success") => { setMsg({ t, type }); setTimeout(() => setMsg(null), 2500); };

  const loadPat = async () => {
    try {
      const raw = await storage.get("patients").then(r => r ? r.value : null);
      if (raw) setSaved(JSON.parse(raw));
    } catch (e) { /* ignore */ }
  };

  const newPat = () => {
    setPat({ id: "", firstName: "", lastName: "", dob: "", date: new Date().toISOString().slice(0, 10), examType: "Follow-up", clinician: "" });
    setImp({}); setPb({}); setDf({}); setPstd({}); setRisk({}); setVisits({});
    setPSearch(""); setShowPL(false); setTab(0);
  };

  const saveAll = async () => {
    const pid = pat.id || pat.lastName || "patient_" + Date.now();
    const data = { pat: { ...pat, id: pid }, imp, pb, df, pstd, risk, visits, ts: new Date().toISOString() };
    try {
      await storage.set("case_" + pid, JSON.stringify(data));
      const list = [...saved.filter((s) => s.id !== pid), { id: pid, name: `${pat.lastName}, ${pat.firstName}`, ts: data.ts }];
      await storage.set("patients", JSON.stringify(list));
      setSaved(list);
      setPat((p) => ({ ...p, id: pid }));
      flash("Saved: " + pid);
    } catch (e) { flash("Save error: " + e.message, "error"); }
  };

  const loadCase = async (pid) => {
    try {
      const raw = await storage.get("case_" + pid).then(r => r ? r.value : null);
      if (!raw) { flash("Not found", "error"); return; }
      const data = JSON.parse(raw);
      setPat(data.pat || {}); setImp(data.imp || {}); setPb(data.pb || {}); setDf(data.df || {}); setPstd(data.pstd || {}); setRisk(data.risk || {}); setVisits(data.visits || {});
      setListOpen(false); setTab(0);
      flash("Loaded: " + pid);
    } catch (e) { flash("Load error: " + e.message, "error"); }
  };

  const deleteCase = async (pid) => {
    try {
      await storage.delete("case_" + pid);
      const list = saved.filter((s) => s.id !== pid);
      await storage.set("patients", JSON.stringify(list));
      setSaved(list);
      flash("Deleted: " + pid);
    } catch (e) { flash("Delete error: " + e.message, "error"); }
  };

  const IcoDefect = ({ size = 18 }) => (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M4 28 L4 54 Q4 58 8 58 L56 58 Q60 58 60 54 L60 28 L50 28 Q44 28 40 32 Q36 36 36 36 L36 28 L28 28 L28 36 Q28 36 24 32 Q20 28 14 28 Z" fill="#F5DEB3" stroke="#8D6E63" strokeWidth="1.5"/>
      <rect x="29" y="12" width="6" height="40" rx="1" fill="#546E7A" stroke="#37474F" strokeWidth="1"/>
      <line x1="28" y1="18" x2="36" y2="18" stroke="#37474F" strokeWidth="1.2"/>
      <line x1="28" y1="23" x2="36" y2="23" stroke="#37474F" strokeWidth="1.2"/>
      <line x1="28" y1="28" x2="36" y2="28" stroke="#37474F" strokeWidth="1.2"/>
      <line x1="28" y1="33" x2="36" y2="33" stroke="#37474F" strokeWidth="1.2"/>
      <line x1="28" y1="38" x2="36" y2="38" stroke="#37474F" strokeWidth="1.2"/>
      <line x1="28" y1="43" x2="36" y2="43" stroke="#37474F" strokeWidth="1.2"/>
      <line x1="28" y1="48" x2="36" y2="48" stroke="#37474F" strokeWidth="1.2"/>
      <line x1="14" y1="28" x2="28" y2="36" stroke="#D32F2F" strokeWidth="1.8" strokeDasharray="2 1"/>
      <line x1="50" y1="28" x2="36" y2="36" stroke="#D32F2F" strokeWidth="1.8" strokeDasharray="2 1"/>
    </svg>
  );

  const IcoPSTD = ({ size = 18 }) => (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M4 16 Q10 12 18 14 Q24 16 28 24 Q30 28 32 28 Q34 28 36 24 Q40 16 46 14 Q54 12 60 16 L60 52 Q60 58 54 58 L10 58 Q4 58 4 52Z" fill="#E57373" stroke="#C62828" strokeWidth="1.5"/>
      <rect x="29" y="12" width="6" height="36" rx="1" fill="#546E7A" stroke="#37474F" strokeWidth="1"/>
      <line x1="28" y1="17" x2="36" y2="17" stroke="#37474F" strokeWidth="1.2"/>
      <line x1="28" y1="22" x2="36" y2="22" stroke="#37474F" strokeWidth="1.2"/>
      <line x1="28" y1="27" x2="36" y2="27" stroke="#37474F" strokeWidth="1.2"/>
      <line x1="28" y1="32" x2="36" y2="32" stroke="#37474F" strokeWidth="1.2"/>
      <line x1="28" y1="37" x2="36" y2="37" stroke="#37474F" strokeWidth="1.2"/>
      <line x1="28" y1="42" x2="36" y2="42" stroke="#37474F" strokeWidth="1.2"/>
      <rect x="30" y="6" width="4" height="7" rx="1" fill="#78909C" stroke="#37474F" strokeWidth="0.8"/>
      <line x1="20" y1="14" x2="20" y2="26" stroke="#D32F2F" strokeWidth="1.5"/>
      <polygon points="20,27 18,23 22,23" fill="#D32F2F"/>
      <line x1="44" y1="14" x2="44" y2="26" stroke="#D32F2F" strokeWidth="1.5"/>
      <polygon points="44,27 42,23 46,23" fill="#D32F2F"/>
    </svg>
  );

  const tabs = [
    { l: "Odontogram", e: "\u{1F9B7}" },
    { l: "Parameters", e: "\u{1F4CF}" },
    { l: "Defect Morphology", e: <IcoDefect size={18} /> },
    { l: "PSTD", e: <IcoPSTD size={18} /> },
    { l: "Risk Factors", e: "\u26A0\uFE0F" },
    { l: "Monitoring", e: "\u{1F4CA}" },
  ];

  return (
    <div style={{ fontFamily: "'Inter','Segoe UI',system-ui,sans-serif", maxWidth: 1200, margin: "0 auto", padding: "0 8px 20px", background: "#FFF", minHeight: "100vh" }}>
      {/* HEADER */}
      <div className="no-print resp-header" style={{ background: `linear-gradient(135deg, ${C.hd} 0%, #0F5B8C 100%)`, borderRadius: "0 0 14px 14px", padding: "12px 16px", marginBottom: 8, boxShadow: "0 2px 12px rgba(0,0,0,0.15)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 6 }}>
          <div>
            <div className="resp-header-title" style={{ fontSize: 22, fontWeight: 900, color: "#FFF", letterSpacing: "-0.5px" }}>ImplantChart{"\u2122"} <span style={{ fontSize: 11, fontWeight: 400, opacity: 0.7 }}>v0.2</span></div>
            <div className="resp-header-sub" style={{ fontSize: 10, color: "rgba(255,255,255,0.65)" }}>Peri-Implant Research Tool — Villa-Campos O. — USP</div>
          </div>
          <div style={{ display: "flex", gap: 4 }}>
            <button onClick={() => setListOpen((p) => !p)} style={{ padding: "5px 10px", borderRadius: 6, border: "1px solid rgba(255,255,255,0.3)", background: "rgba(255,255,255,0.1)", color: "#FFF", fontSize: 11, fontWeight: 700, cursor: "pointer" }}>{"\u{1F4C2}"} Cases</button>
            <button onClick={newPat} style={{ padding: "5px 10px", borderRadius: 6, border: "1px solid rgba(255,255,255,0.3)", background: "rgba(255,255,255,0.1)", color: "#FFF", fontSize: 11, fontWeight: 700, cursor: "pointer" }}>+ New</button>
            <button onClick={() => saveAll()} style={{ padding: "5px 12px", borderRadius: 6, border: "none", background: C.a, color: "#FFF", fontSize: 11, fontWeight: 800, cursor: "pointer" }}>{"\u{1F4BE}"} Save</button>
          </div>
        </div>
      </div>

      {/* FLASH MESSAGE */}
      {msg && (
        <div style={{ padding: "6px 12px", borderRadius: 6, marginBottom: 6, fontSize: 12, fontWeight: 700,
          background: msg.type === "error" ? C.dL : C.aL,
          color: msg.type === "error" ? C.d : "#1A7A5A",
          border: `1px solid ${msg.type === "error" ? C.d : C.a}`,
          textAlign: "center" }}>
          {msg.t}
        </div>
      )}

      {/* PATIENT LIST PANEL */}
      {listOpen && (
        <div style={{ background: "#F8FAFB", borderRadius: 8, padding: 10, marginBottom: 8, border: `1px solid ${C.b}` }}>
          <div style={{ fontSize: 13, fontWeight: 800, color: C.hd, marginBottom: 6 }}>{"\u{1F4C2}"} Saved Cases ({saved.length})</div>
          {saved.length === 0 && <div style={{ fontSize: 12, color: C.tm, padding: 8, textAlign: "center" }}>No saved cases yet.</div>}
          {saved.map((s) => (
            <div key={s.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "6px 8px", borderRadius: 6, background: "#FFF", border: `1px solid ${C.b}`, marginBottom: 4 }}>
              <div>
                <span style={{ fontWeight: 700, fontSize: 13, color: C.hd }}>{s.name || s.id}</span>
                <span style={{ fontSize: 10, color: C.tm, marginLeft: 8 }}>{s.ts ? new Date(s.ts).toLocaleDateString() : ""}</span>
              </div>
              <div style={{ display: "flex", gap: 4 }}>
                <button onClick={() => loadCase(s.id)} style={{ padding: "3px 10px", borderRadius: 4, border: `1px solid ${C.p}`, background: "#FFF", color: C.p, fontSize: 11, fontWeight: 700, cursor: "pointer" }}>Load</button>
                <button onClick={() => deleteCase(s.id)} style={{ padding: "3px 10px", borderRadius: 4, border: `1px solid ${C.d}`, background: "#FFF", color: C.d, fontSize: 11, fontWeight: 700, cursor: "pointer" }}>{"\u2715"}</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TABS */}
      <div className="no-print resp-tabs" style={{ display: "flex", gap: 2, marginBottom: 8, overflowX: "auto" }}>
        {tabs.map((t, i) => (
          <button key={i} onClick={() => setTab(i)}
            style={{ flex: 1, padding: "8px 4px", borderRadius: 8, border: `2px solid ${tab === i ? C.p : C.b}`, background: tab === i ? C.pL : "#FFF", color: tab === i ? C.p : C.tm, fontWeight: tab === i ? 800 : 600, fontSize: 11, cursor: "pointer", minWidth: 70, textAlign: "center", transition: "all 0.15s" }}>
            <div style={{ fontSize: 16, display: "flex", alignItems: "center", justifyContent: "center", height: 20 }}>{t.e}</div>
            {t.l}
          </button>
        ))}
      </div>

      {/* MODULE CONTENT */}
      <style>{`@media print { .module-wrap { border: none !important; padding: 0 !important; box-shadow: none !important; } }`}</style>
      <div className="module-wrap" style={{ background: "#FFF", borderRadius: 10, border: `1px solid ${C.b}`, padding: 12, minHeight: 200 }}>
        <div className="no-print" style={{ fontSize: 14, fontWeight: 800, color: C.hd, marginBottom: 8, display: "flex", alignItems: "center", gap: 6 }}>
          <span style={{ fontSize: 18, display: "flex", alignItems: "center", justifyContent: "center", width: 20, height: 20 }}>{tabs[tab].e}</span> {tabs[tab].l}
        </div>
        {tab === 0 && <M1 imp={imp} setImp={setImp} pat={pat} setPat={setPat} pSearch={pSearch} setPSearch={setPSearch} showPL={showPL} setShowPL={setShowPL} loadPat={loadPat} newPat={newPat} />}
        {tab === 1 && <M2 imp={imp} pb={pb} setPb={setPb} />}
        {tab === 2 && <M3 imp={imp} df={df} setDf={setDf} />}
        {tab === 3 && <M4 imp={imp} pstd={pstd} setPstd={setPstd} />}
        {tab === 4 && <M5 risk={risk} setRisk={setRisk} />}
        {tab === 5 && <M6 imp={imp} pat={pat} pb={pb} df={df} pstd={pstd} risk={risk} visits={visits} setVisits={setVisits} />}
      </div>

      {/* NAVIGATION BUTTONS */}
      <div className="no-print resp-nav" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 0", gap: 8 }}>
        <button onClick={() => setTab((t) => Math.max(0, t - 1))} disabled={tab === 0}
          style={{ padding: "8px 18px", borderRadius: 8, border: `1.5px solid ${tab === 0 ? C.b : C.p}`, background: tab === 0 ? "#F1F5F9" : "#FFF", color: tab === 0 ? C.tm : C.p, fontWeight: 700, fontSize: 12, cursor: tab === 0 ? "default" : "pointer", opacity: tab === 0 ? 0.5 : 1 }}>
          {"\u2190"} Previous
        </button>
        <button onClick={() => saveAll()}
          style={{ padding: "8px 24px", borderRadius: 8, border: "none", background: C.a, color: "#FFF", fontWeight: 800, fontSize: 13, cursor: "pointer" }}>
          {"\u{1F4BE}"} Save
        </button>
        <button onClick={() => setTab((t) => Math.min(5, t + 1))} disabled={tab === 5}
          style={{ padding: "8px 18px", borderRadius: 8, border: `1.5px solid ${tab === 5 ? C.b : C.p}`, background: tab === 5 ? "#F1F5F9" : C.p, color: tab === 5 ? C.tm : "#FFF", fontWeight: 700, fontSize: 12, cursor: tab === 5 ? "default" : "pointer", opacity: tab === 5 ? 0.5 : 1 }}>
          Next {"\u2192"}
        </button>
      </div>

      {/* FOOTER */}
      <div className="no-print" style={{ textAlign: "center", padding: "12px 0 4px", fontSize: 10, color: C.tm }}>
        ImplantChart{"\u2122"} v0.2 — Research Tool — {"\u00A9"} {new Date().getFullYear()} Villa-Campos O. — USP — EFP 2026
      </div>
    </div>
  );
}
