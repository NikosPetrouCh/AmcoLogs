const dropzone = document.querySelector("#dropzone");
const fileInput = document.querySelector("#file-input");
const browse = document.querySelector("#browse");
const statusLine = document.querySelector("#status-line");
const summary = document.querySelector("#summary");
const categories = document.querySelector("#categories");
const selection = document.querySelector("#selection");
const dbForm = document.querySelector("#db-form");
const dbStatus = document.querySelector("#db-status");
const dbDot = document.querySelector("#db-dot");
const dbView = document.querySelector("#db-view");
const dbBody = document.querySelector("#db-body");
dbBody.addEventListener("click", (event) => {
  const day = event.target.closest("[data-general-day]");
  if (day) {
    generalDay = day.dataset.generalDay;
    generalBatchId = null;
    renderExcelArchive();
    return;
  }
  const batch = event.target.closest("[data-general-batch]");
  if (batch) {
    generalBatchId = batch.dataset.generalBatch;
    renderExcelArchive();
    return;
  }
  const back = event.target.closest("[data-general-back]");
  if (back) {
    if (back.dataset.generalBack === "days") {
      generalDay = null;
    }
    generalBatchId = null;
    renderExcelArchive();
    return;
  }
  const resume = event.target.closest("[data-resume-batch]");
  if (resume) {
    resumeBatch(resume.dataset.resumeBatch);
    return;
  }
  const openCaseDevices = event.target.closest("[data-desk-open]");
  if (openCaseDevices) {
    deskCaseFocus = openCaseDevices.dataset.deskOpen;
    deskResultLines = null;
    renderDatabase();
    return;
  }
  const closeDesk = event.target.closest("[data-desk-close]");
  if (closeDesk) {
    if (deskResultLines) {
      deskResultLines = null;
    } else {
      deskCaseFocus = null;
    }
    renderDatabase();
    return;
  }
  const viewResult = event.target.closest("[data-desk-view]");
  if (viewResult) {
    showDeskResult(viewResult.dataset.deskView, viewResult.dataset.deskDevice, viewResult.dataset.deskDay);
    return;
  }
  const continueDevice = event.target.closest("[data-desk-continue]");
  if (continueDevice) {
    continueDeskDevice(continueDevice.dataset.deskContinue, continueDevice.dataset.deskDevice, continueDevice.dataset.deskDay);
    return;
  }
  const investigate = event.target.closest("[data-desk-investigate]");
  if (investigate) {
    investigateDeskSelection();
    return;
  }
  const editDevice = event.target.closest("[data-desk-edit]");
  if (editDevice) {
    deskEditKey = deskEditKey === editDevice.dataset.deskEdit ? null : editDevice.dataset.deskEdit;
    renderDatabase();
    return;
  }
  const deleteDevice = event.target.closest("[data-desk-delete-device]");
  if (deleteDevice) {
    deleteDeskDevice(deleteDevice.dataset.deskDeleteDevice);
    return;
  }
  const deleteCase = event.target.closest("[data-desk-delete-case]");
  if (deleteCase) {
    deleteDeskCase(deleteCase.dataset.deskDeleteCase, deleteCase.dataset.deskFile || "");
    return;
  }
  const deleteBatch = event.target.closest("[data-delete-batch]");
  if (deleteBatch) {
    deleteLegacyBatch(deleteBatch.dataset.deleteBatch, deleteBatch.dataset.deskFile || "");
    return;
  }
  const up = event.target.closest("[data-desk-up]");
  if (up) {
    if (currentView === "ips") {
      if (deskOperator === "OSETH" && deskMobility) {
        deskMobility = null;
      } else if (deskOperator === "OASA" && deskNetwork) {
        deskNetwork = null;
      } else {
        deskOperator = null;
        deskNetwork = null;
        deskMobility = null;
      }
    } else if (deskOperator === "OASA" && deskNetwork && (currentView === "errors" || generalMode === "devices")) {
      deskNetwork = null;
    } else {
      deskOperator = null;
      deskNetwork = null;
      generalMode = null;
      errorView = null;
    }
    deskCaseFocus = null;
    deskResultLines = null;
    renderDatabase();
    return;
  }
  const shelf = event.target.closest("[data-desk-shelf]");
  if (shelf) {
    const [operator, kind] = shelf.dataset.deskShelf.split("-");
    deskOperator = operator === "oasa" ? "OASA" : "OSETH";
    generalMode = kind === "excel" ? "exceptions" : "devices";
    deskNetwork = deskOperator === "OASA" && generalMode === "exceptions" ? "METRO" : null;
    errorView = null;
    deskCaseFocus = null;
    deskResultLines = null;
    renderDatabase();
    return;
  }
  const reportShelf = event.target.closest("[data-error-shelf]");
  if (reportShelf) {
    const [operator, view] = reportShelf.dataset.errorShelf.split("-");
    deskOperator = operator === "oasa" ? "OASA" : "OSETH";
    errorView = view;
    generalMode = null;
    deskNetwork = null;
    renderDatabase();
    return;
  }
  const operator = event.target.closest("[data-desk-operator]");
  if (operator) {
    deskOperator = operator.dataset.deskOperator;
    deskNetwork = null;
    deskMobility = null;
    generalMode = null;
    errorView = null;
    renderDatabase();
    return;
  }
  const mobility = event.target.closest("[data-desk-mobility]");
  if (mobility) {
    deskMobility = mobility.dataset.deskMobility;
    renderDatabase();
    return;
  }
  const network = event.target.closest("[data-desk-network]");
  if (network) {
    deskNetwork = network.dataset.deskNetwork;
    if (currentView === "ips") {
      generalMode = null;
      errorView = null;
    }
    renderDatabase();
    return;
  }
  const mode = event.target.closest("[data-general-mode]");
  if (mode) {
    generalMode = mode.dataset.generalMode;
    renderExcelArchive();
    return;
  }
  const errorMode = event.target.closest("[data-error-view]");
  if (errorMode) {
    errorView = errorMode.dataset.errorView;
    renderErrorReports();
    return;
  }
  const openCase = event.target.closest("[data-desk-resume]");
  if (openCase) {
    resumeDeskCase(openCase.dataset.deskResume);
  }
});
dbBody.addEventListener("change", (event) => {
  const target = event.target;
  if (target.dataset.deskPickDevice) {
    const id = target.dataset.deskPickDevice;
    document.querySelectorAll(`input[data-desk-pick][data-desk-device="${cssAttr(id)}"]`).forEach((box) => {
      box.checked = target.checked;
      if (target.checked) {
        deskPick.add(box.dataset.deskPick);
      } else {
        deskPick.delete(box.dataset.deskPick);
      }
    });
    target.indeterminate = false;
    return;
  }
  if (target.dataset.deskPick) {
    if (target.checked) {
      deskPick.add(target.dataset.deskPick);
    } else {
      deskPick.delete(target.dataset.deskPick);
    }
    syncDeviceMarks();
    return;
  }
  if (target.dataset.caseDate) {
    const iso = isoFromDisplay(target.value);
    const note = document.querySelector("#desk-date-status");
    if (String(target.value || "").trim() && !iso) {
      if (note) {
        note.textContent = t("Γράψε την ημερομηνία ως dd/mm/yyyy.");
      }
      return;
    }
    if (note) {
      note.textContent = "";
    }
    patchDeskCase(target.dataset.caseDate, { hasFileDate: true, fileDate: iso });
  } else if (target.dataset.caseFault) {
    patchDeskCase(target.dataset.caseFault, { hasFaultType: true, faultType: target.value });
  } else if (target.dataset.caseConclusion) {
    patchDeskCase(target.dataset.caseConclusion, { hasConclusion: true, conclusion: target.value });
  } else if (target.dataset.lineLogs) {
    patchDeskLine(target.dataset.lineLogs, { logsDownloaded: target.checked });
  } else if (target.dataset.lineFault) {
    patchDeskLine(target.dataset.lineFault, { hasFaultType: true, faultType: target.value });
  } else if (target.dataset.lineConclusion) {
    patchDeskLine(target.dataset.lineConclusion, { hasConclusion: true, conclusion: target.value });
  }
});
const kicker = document.querySelector("#kicker");
const stageTitle = document.querySelector("#stage-title");
const stageLede = document.querySelector("#stage-lede");
const stepExcel = document.querySelector("#step-excel");
const stepIps = document.querySelector("#step-ips");
const stepDownload = document.querySelector("#step-download");
const stepDiagnosis = document.querySelector("#step-diagnosis");
const ipBody = document.querySelector("#ip-body");
const dlBody = document.querySelector("#dl-body");
const dxBody = document.querySelector("#dx-body");
const prBody = document.querySelector("#pr-body");
const stepProcess = document.querySelector("#step-process");
const deviceEntry = document.querySelector("#device-entry");
const deviceEntryError = document.querySelector("#device-entry-error");
const deviceNetwork = document.querySelector("#device-network");
const deviceOperator = deviceEntry.querySelector("[name=operator]");
deviceOperator.addEventListener("change", syncEntryNetwork);
syncEntryNetwork();
deviceEntry.querySelector("#device-search-mode").addEventListener("change", syncDeviceSearch);
deviceEntry.querySelector("#device-log-service").addEventListener("change", syncDeviceSearch);
syncDeviceSearch();
document.querySelector("#entry-choice").addEventListener("click", (event) => {
  const card = event.target.closest("[data-entry]");
  if (card) {
    showEntryKind(card.dataset.entry);
  }
});
document.querySelector("#step-excel").addEventListener("click", (event) => {
  if (event.target.closest(".entry-back")) {
    returnHome();
  }
});
document.querySelector("#home-brand").addEventListener("click", () => returnHome());

function showEntryKind(kind) {
  const choice = document.querySelector("#entry-choice");
  const work = document.querySelector("#entry-work");
  choice.hidden = Boolean(kind);
  work.hidden = !kind;
  document.querySelector("#entry-device").hidden = kind !== "device";
  document.querySelector("#entry-file").hidden = kind !== "exceptions";
}

function returnHome() {
  importedRows = [];
  devices = [];
  fileName = "";
  importProfile = "OSETH";
  entryOperator = null;
  entryNetwork = null;
  currentBatchId = null;
  investigationDevices = [];
  selectedInvestigationDeviceId = null;
  selectedServiceAccountId = null;
  deviceWorkflowActive = false;
  reachedIps = false;
  reachedLogs = false;
  reachedDiagnosis = false;
  reportReady = false;
  reportChecked = false;
  reportManual = false;
  deviceSlices = [];
  lastFindings = [];
  deviceProgress = {};
  batchMode = false;
  batchSelection = new Set();
  findingsDeviceIds = null;
  activeCaseId = null;
  activeCaseLines = [];
  currentStep = 1;
  currentView = "flow";
  dropzone.classList.remove("compact");
  fileInput.value = "";
  document.querySelector("#entry-file").classList.remove("filed");
  deviceEntry.reset();
  syncEntryNetwork();
  syncDeviceSearch();
  setDeviceError("");
  summary.hidden = true;
  summary.innerHTML = "";
  categories.hidden = true;
  categories.innerHTML = "";
  selection.hidden = true;
  selection.innerHTML = "";
  statusLine.hidden = true;
  statusLine.textContent = "";
  statusLine.classList.remove("error");
  showEntryKind(null);
  renderApp();
}

const STEP_LEDE = {
  2: "Ping και αντιστοίχιση CTVM σε IP. Ό,τι λείπει το γράφεις χειροκίνητα και μένει στη βάση CTVM IPs.",
  3: "Κατέβασμα μόνο για συσκευές που απάντησαν στο ping. Σταθερά έρχεται το nlog. Κινητά κάνουν sudo zip και κατεβαίνει το zip, στο Desktop\\Amco files\\κωδικός συσκευής.",
  4: "Η συναλλαγή ανοίγει μέσα στο log και συγκρίνεται με το αρχέτυπο του φορέα.",
  5: "Εδώ κλείνει το αρχείο: YES ή NO. Αυτόματο YES είναι ο τύπος 03 και ο τύπος 02 με ποσό 0,02."
};

const STEP_TITLE = {
  1: "Εισαγωγή συσκευών",
  2: "Ping",
  3: "Logs",
  4: "Διάγνωση",
  5: "Πόρισμα"
};

function stepCopy(step) {
  return {
    kicker: tFill("Βήμα {n} από 5", { n: step }),
    title: t(STEP_TITLE[step]),
    lede: STEP_LEDE[step] ? t(STEP_LEDE[step]) : ""
  };
}

function databaseCopy(view) {
  const ledes = {
    errors: "Τέσσερις φάκελοι: κατά συσκευή και κατά τύπο σφάλματος, χωριστά για OSETH και για OASA. Στον OASA διαλέγεις TRAM ή METRO.",
    ips: "Αντιστοιχίες από Ips_TVM360.json και Ips_Mobile.json. Ό,τι γράφεται μένει και στη βάση και στο αντίστοιχο αρχείο.",
    general: "Τέσσερις φάκελοι: Oseth excel, Oasa excel, Devices Oseth και Devices Oasa. Το Excel του OASA είναι το METRO. Στις συσκευές του OASA διαλέγεις TRAM ή METRO.",
    connection: "Η σύνδεση μένει σε αυτό το μηχάνημα. Το online και το offline φαίνονται πάνω στο κουμπί."
  };
  const titles = {
    errors: "Error reports",
    ips: "CTVM IPs",
    general: "General",
    connection: "Connection"
  };
  return {
    kicker: "Database",
    title: titles[view],
    lede: t(ledes[view] || "")
  };
}

let currentStep = 1;
let currentView = "flow";
let importedRows = [];
let fileName = "";
let importProfile = "OSETH";
let entryOperator = null;
let entryNetwork = null;
let deskOperator = null;
let deskNetwork = null;
let deskMobility = null;
let generalMode = null;
let errorView = null;
let activeCaseId = null;
let activeCaseLines = [];
let devices = [];
let reachedIps = false;
let reachedLogs = false;
let reachedDiagnosis = false;
let reportReady = false;
let reportChecked = false;
let reportManual = false;
let deviceSlices = [];
let lastFindings = [];
let deviceProgress = {};
const storedTransactions = new Map();
let batchMode = false;
let batchSelection = new Set();
let findingsDeviceIds = null;
let generalDay = null;
let generalBatchId = null;
let deskCaseFocus = null;
let deskPick = new Set();
let deskVisibleLines = [];
let deskEditKey = null;
let lastExcelFile = null;
let deskResultLines = null;
let currentBatchId = null;
let investigationDevices = [];
let selectedInvestigationDeviceId = null;
let selectedServiceAccountId = null;
let deviceWorkflowActive = false;

browse.addEventListener("click", () => fileInput.click());
fileInput.addEventListener("change", () => {
  if (fileInput.files[0]) {
    uploadExcel(fileInput.files[0]);
  }
});

["dragenter", "dragover"].forEach((eventName) => {
  dropzone.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropzone.classList.add("hover");
  });
});

["dragleave", "drop"].forEach((eventName) => {
  dropzone.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropzone.classList.remove("hover");
  });
});

dropzone.addEventListener("drop", (event) => {
  const file = event.dataTransfer.files[0];
  if (file) {
    uploadExcel(file);
  }
});

deviceEntry.addEventListener("submit", (event) => {
  event.preventDefault();
  submitDeviceEntry(new FormData(deviceEntry));
});

document.querySelector(".pipeline").addEventListener("click", (event) => {
  const button = event.target.closest(".pipeline-btn");
  if (!button || button.disabled) {
    return;
  }
  currentView = "flow";
  goToStep(Number(button.dataset.step));
});

document.querySelector(".db-nav").addEventListener("click", (event) => {
  const button = event.target.closest(".db-link");
  if (!button) {
    return;
  }
  openDatabase(button.dataset.db);
});

dbForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(dbForm).entries());
  setDbStatus("pending", t("Σύνδεση..."));
  const response = await fetch("/api/database/connect", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      host: data.host,
      port: Number(data.port),
      user: data.user,
      password: data.password,
      database: data.database
    })
  });
  const payload = await response.json();
  renderDbStatus(payload);
  if (currentView !== "flow") {
    renderDatabase();
  }
});

async function loadInvestigationDevices() {
    if (!currentBatchId) {
        console.warn("Δεν υπάρχει ενεργό Batch ID.");
        return [];
    }

    const response = await fetch(
        `/api/devices/investigation/${currentBatchId}`
    );

    if (!response.ok) {
        throw new Error("Αποτυχία φόρτωσης συσκευών.");
    }

    return await response.json();
}

async function uploadExcel(file, replace = false) {
  lastExcelFile = file;
  setStatus("Διάβασμα " + file.name + "...");
  const body = new FormData();
  body.append("file", file);
  const response = await fetch(`/api/imports/excel?persist=true${replace ? "&replace=true" : ""}`, {
    method: "POST",
    body
  });
  const payload = await response.json();
  if (!response.ok) {
    setStatus(payload.message || "Αποτυχία εισαγωγής.", true);
    return;
  }

  await renderImport(payload);
}

async function renderImport(payload) {
  const importData = payload.import;
    currentBatchId = payload.saved?.batchId || null;
    console.log("Current Batch ID:", currentBatchId);
    try {
        investigationDevices = await loadInvestigationDevices();
        console.log("Investigation devices:", investigationDevices);
    } catch (error) {
        console.error("Σφάλμα φόρτωσης συσκευών:", error);
        investigationDevices = [];
    }
  importedRows = importData.rows || [];
  importProfile = importData.profile || "OSETH";
  fileName = importData.fileName;
  refreshDevices();
  dropzone.classList.remove("compact");
  document.querySelector("#entry-choice").hidden = true;
  document.querySelector("#entry-work").hidden = false;
  document.querySelector("#entry-device").hidden = true;
  document.querySelector("#entry-file").hidden = false;
  document.querySelector("#entry-file").classList.add("filed");
  currentStep = 1;
  currentView = "flow";
  reachedIps = false;
  reachedLogs = false;
  reachedDiagnosis = false;
  reportReady = false;
  reportChecked = false;
  reportManual = false;
  deviceSlices = [];
  lastFindings = [];
  findingsDeviceIds = null;
  batchMode = false;
  batchSelection = new Set();

  const warnings = (importData.warnings || []).join(" ");
  setStatus(() => {
    const savedNote = payload.saved
      ? `${t("Στο General:")} ${payload.saved.title}. ${payload.saved.yesCount} YES, ${payload.saved.pendingCount} ${t("εκκρεμεί")}. ${payload.persistMessage ? t(payload.persistMessage) : ""}`
      : t(payload.persistMessage || "Το αρχείο διαβάστηκε.");
    return savedNote + (warnings ? " " + warnings : "");
  });

  paintFileSummary();
  if (payload.alreadyStored && lastExcelFile) {
    summary.insertAdjacentHTML("beforeend", `
      <div class="actions">
        <button type="button" class="primary" id="replace-excel">${t("Αντικατάσταση του προηγούμενου")}</button>
      </div>`);
    document.querySelector("#replace-excel")?.addEventListener("click", () => uploadExcel(lastExcelFile, true));
  }

  if (importProfile === "OASA") {
    renderOasaScreen();
  } else {
    renderScreen();
  }
  renderApp();
  loadFlowProgress();
}

async function submitDeviceEntry(data) {
  const ctvm = String(data.get("ctvm") || "").trim().toUpperCase();
  const logDate = String(data.get("logDate") || "").trim();
  const operator = String(data.get("operator") || "OSETH");
  const network = operator === "OASA" ? String(data.get("network") || "TRAM") : null;
  const faultType = String(data.get("faultType") || "").trim();
  const searchMode = String(data.get("searchMode") || "transaction");
  const logService = String(data.get("logService") || "middleware");
  const clockTime = String(data.get("clockTime") || "").trim();
  const rangeFrom = String(data.get("rangeFrom") || "").trim();
  const rangeUntil = String(data.get("rangeUntil") || "").trim();
  const grepText = String(data.get("grepText") || "").trim();
  if (!/^CTVM\d{8}$/.test(ctvm)) {
    setDeviceError("Το CTVM πρέπει να είναι CTVM και 8 ψηφία.");
    return;
  }

  if (searchMode === "transaction" && logService === "middleware" && clockTime && !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(clockTime)) {
        setDeviceError("Η ώρα της συναλλαγής γράφεται 08:23.");
        return;
    }

  if (searchMode === "range" && (!rangeFrom || !rangeUntil || rangeUntil < rangeFrom)) {
    setDeviceError("Το εύρος χρειάζεται από και έως, με το έως μετά το από.");
    return;
  }
  if (searchMode === "range" && daysBetween(rangeFrom, rangeUntil).length > 31) {
    setDeviceError("Το εύρος είναι πάνω από 31 ημέρες.");
    return;
  }
  if (searchMode === "range" && !grepText) {
    setDeviceError("Στο εύρος ημερομηνιών γράψε το log που θα γίνει grep.");
    return;
  }
  setDeviceError("");
  const lookedUp = await fetch("/api/devices/resolve", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ serviceAccountIds: [ctvm] })
  }).then((response) => response.ok ? response.json() : { hits: [] }).catch(() => ({ hits: [] }));
  const hit = (lookedUp.hits || [])[0] || {};
  entryOperator = operator;
  entryNetwork = network;
  importProfile = "DEVICE";
  fileName = ctvm;
  importedRows = [{
    rowNumber: 1,
    mobility: classifyMobility(ctvm),
    disposition: "NeedsIp",
    decision: null,
    screenReason: "Καταχώρηση μίας συσκευής.",
    oasaTerminal: hit.terminal || null,
    stationName: hit.station || null,
    logService,
    operator,
    clockTime: searchMode === "transaction" && logService === "middleware" ? (clockTime || null) : null,
    searchMode,
    rangeFrom: searchMode === "range" ? rangeFrom : null,
    rangeUntil: searchMode === "range" ? rangeUntil : null,
    grepText: searchMode === "range" ? grepText : null,
    immediate: {
      serviceAccountId: ctvm,
      transactionDate: searchMode === "range" ? rangeFrom : (logDate || null),
      amount: null,
      eticketTransactionResult: null,
      rrn: null,
      transactionId: null
    }
  }];
  refreshDevices();
  dropzone.classList.remove("compact");
  currentStep = 1;
  currentView = "flow";
  reachedIps = false;
  reachedLogs = false;
  reachedDiagnosis = false;
  reportReady = false;
  reportChecked = false;
  reportManual = false;
  deviceSlices = [];
  lastFindings = [];
  const filed = await postDeskCase({
    operator,
    network,
    origin: "device",
    fileName: ctvm,
    fileDate: logDate || null,
    faultType: faultType || null,
    serviceAccountId: ctvm,
    lines: [{
      rowNumber: 1,
      serviceAccountId: ctvm,
      faultType: faultType || null,
      terminalCode: hit.terminal || null,
      stationName: hit.station || null,
      transactionDate: logDate ? `${logDate}T00:00:00` : null
    }]
  });
  const place = operator === "OASA" ? `OASA · ${network}` : "OSETH";
  const stationNote = hit.station ? ` Σταθμός: ${hit.station}.` : "";
  const storedNote = filed?.payload?.alreadyStored
    ? t("Η διερεύνηση αυτής της ημέρας υπάρχει ήδη.")
    : `Μπήκε στις συσκευές του ${place}. Η IP είναι στο επόμενο βήμα.`;
  setStatus(`${ctvm}.${stationNote} ${filed && filed.error ? filed.error : storedNote}`);
  summary.hidden = false;
  summary.innerHTML = `
    <h2>${escapeHtml(ctvm)}</h2>
    <p>Μία συσκευή.${hit.station ? ` Σταθμός ${escapeHtml(hit.station)}.` : ""}${hit.terminal ? ` Τερματικό ${escapeHtml(hit.terminal)}.` : ""} Η IP συμπληρώνεται στο επόμενο βήμα.${logDate ? ` Ημερομηνία log: ${escapeHtml(logDate)}.` : " Χωρίς ημερομηνία log."}</p>
  `;
  renderDeviceScreen();
  renderApp();
  loadFlowProgress();
}

function setDeviceError(text) {
  deviceEntryError.hidden = !text;
  deviceEntryError.textContent = text;
}

function classifyMobility(id) {
  const digits = String(id || "").replace(/\D/g, "");
  if (digits.startsWith("36")) return "Fixed";
  if (digits.startsWith("4")) return "Mobile";
  return "Unknown";
}

function renderDeviceScreen() {
  const device = devices[0];
  categories.hidden = false;
  categories.innerHTML = `
    <div class="result-card ip">
      <div class="result-code word">${escapeHtml(device?.serviceAccountId || "")}</div>
      <p class="result-meta">${escapeHtml(device?.stationName || device?.station || "χωρίς σταθμό")} · ${mobilityLabel(device?.mobility)}</p>
      ${device ? progressBoxes(device.serviceAccountId) : ""}
    </div>
  `;
  selection.hidden = false;
  selection.innerHTML = `
    <h2>Καταχωρήθηκε</h2>
    <p>Η IP δεν μπαίνει εδώ. Στο επόμενο βήμα τη φέρνει η βάση ή τη γράφεις εσύ, και μετά γίνονται ping και logs όπως σε κάθε συσκευή.</p>
    <div class="actions">
      <button type="button" class="primary" id="to-ips" onclick="goToStep(2)">${t("Συνέχεια στις IPs")}</button>
    </div>
  `;
}

function renderOasaScreen() {
    const ready = importedRows.filter((row) => row.resolvedIp);

    const needsIp = importedRows.filter(
        (row) => !row.resolvedIp && row.immediate?.serviceAccountId
    );

    const unmatched = importedRows.filter(
        (row) => !row.immediate?.serviceAccountId
    );
    const type03 = importedRows.filter(
        row => row.statusCode === "03"
    );

    const type02Yes = importedRows.filter(
        row => row.statusCode === "02" &&
            row.disposition === "AutomaticYes"
    );

    const type02Pending = importedRows.filter(
        row => row.statusCode === "02" &&
            row.disposition === "NeedsIp"
    );
  categories.hidden = false;
  categories.innerHTML = categoryBoard(type02Pending.length, [
    ["out", unmatched.length, "χωρίς αντιστοιχία"],
    ["yes", type03.length, "Τύπος 03 · YES"],
    ["yes", type02Yes.length, "Τύπος 02 · 0,02 € · YES"]
  ]);
  const matched = importedRows.filter((row) => row.immediate?.serviceAccountId);
  selection.hidden = false;
  selection.innerHTML = `
    <h2>${t("ΟΑΣΑ")}</h2>
    <p>${t("Ο κωδικός τερματικού ψάχνει στο Ips_Oasa.json το CTVM, την IP, τον αριθμό τερματικού και το όνομα σταθμού.")}</p>
    ${deviceWorkList()}
    <div class="optional-tables">
      ${oasaDetails(t("Με αντιστοιχία"), matched)}
      ${oasaDetails(t("Χωρίς αντιστοιχία"), unmatched)}
    </div>
    ${resultsBack()}
  `;
}

function oasaDetails(title, rows) {
  if (!rows.length) {
    return "";
  }
  return `<details><summary>${escapeHtml(title)} · ${rows.length}</summary>${oasaTable(rows)}</details>`;
}

function resultsBack() {
  return `<div class="actions actions-back"><button type="button" class="desk-up entry-back">${t("Πίσω στην εισαγωγή")}</button></div>`;
}

function categoryBoard(leadCount, minors) {
  return `
    <article class="result-card lead">
      <div class="result-code">${leadCount}</div>
      <strong>${t("Προς διερεύνηση")}</strong>
      <p class="result-kicker">${t("τύπος 02")}</p>
    </article>
    <div class="category-side">
      ${minors.map(([kind, count, label]) => `
        <article class="result-card minor ${kind}">
          <div class="result-code">${count}</div>
          <p class="result-meta">${escapeHtml(t(label))}</p>
        </article>`).join("")}
    </div>`;
}

function oasaTable(rows) {
    return renderTable(
        [
            t("Τερματικό"),
            "CTVM",
            "IP",
            t("Σταθμός"),
            t("Ημερομηνία"),
            t("Ποσό"),
            t("Κωδ. κατάστασης"),
            t("Κατηγορία"),
            t("Απόφαση"),
            t("Λόγος")
        ],
        rows.map((row) => [
            row.oasaTerminal || "",
            row.immediate?.serviceAccountId || "",
            row.resolvedIp || "",
            row.stationName || "",
            row.immediate?.transactionDate
                ? String(row.immediate.transactionDate).slice(0, 16).replace("T", " ")
                : "",
            row.immediate?.amount ?? "",
            row.statusCode || "",
            row.disposition || "",
            row.decision || "",
            t(row.screenReason || ""),
        ])
    );
}

function blankProgress() {
  return { ipMatched: false, logsDownloaded: false, errorReported: false, findingsReady: false, errorKind: "", errorNote: "" };
}

function progressFor(id) {
  const key = String(id || "");
  if (!deviceProgress[key]) {
    deviceProgress[key] = blankProgress();
  }
  return deviceProgress[key];
}

function viewProgress(id) {
  const stored = progressFor(id);
  const device = devices.find((item) => sameAccount(item.serviceAccountId, id));
  return {
    ...stored,
    ipMatched: stored.ipMatched || Boolean(device?.ip),
    logsDownloaded: stored.logsDownloaded || Boolean(device?.localPath)
  };
}

function deviceIsComplete(id) {
  const progress = viewProgress(id);
  return progress.ipMatched && progress.logsDownloaded && progress.errorReported && progress.findingsReady;
}

function hasDeviceLog(device) {
  return Boolean(device?.localPath) || progressFor(device?.serviceAccountId).logsDownloaded;
}

function transactionKey(row) {
  const id = String(row?.immediate?.transactionId || "").trim();
  if (id) {
    return id;
  }
  const clock = clockForRow(row);
  if (clock) {
    return clock;
  }
  return "row-" + (row?.rowNumber || "");
}

function transactionStoreKey(accountId, key) {
  return String(accountId || "").trim().toUpperCase() + "|" + key;
}

function rememberTransaction(row) {
  if (!row?.serviceAccountId || !row?.transactionKey || !row?.body) {
    return;
  }
  storedTransactions.set(transactionStoreKey(row.serviceAccountId, row.transactionKey), row);
}

function pendingNeedLogs() {
  const ids = new Set(workingDevices().map((device) => device.serviceAccountId));
  return needsIpRows().filter((row) => !ids.size || ids.has(row.immediate?.serviceAccountId));
}

function logsStoredForPending() {
  const rows = pendingNeedLogs();
  if (!rows.length) {
    return true;
  }
  const ids = [...new Set(rows.map((row) => row.immediate?.serviceAccountId))];
  return ids.every((id) => progressFor(id).logsDownloaded);
}

function logsOnHand() {
  return workingDevices().some((device) => hasDeviceLog(device));
}

function canOpenFindings() {
  return importedRows.length > 0
    && reachedDiagnosis
    && logsStoredForPending()
    && (reportReady || devicesReadyForFindings().length > 0);
}

function refreshLogsFlag(id) {
  const rows = needsIpRows().filter((row) => sameAccount(row.immediate?.serviceAccountId, id));
  if (!rows.length) {
    return;
  }
  const complete = rows.every((row) => storedTransactions.has(transactionStoreKey(id, transactionKey(row))));
  if (complete && !progressFor(id).logsDownloaded) {
    markDeviceProgress(id, { logsDownloaded: true });
    noteDeskLogs(id);
  }
}

async function loadStoredTransactions() {
  const scope = flowScope();
  const network = scope.network ? `&network=${encodeURIComponent(scope.network)}` : "";
  const result = await deskFetch(`/api/desk/transaction-logs?operator=${encodeURIComponent(scope.operator)}${network}`);
  if (!Array.isArray(result.payload)) {
    return;
  }
  result.payload.forEach(rememberTransaction);
  [...new Set(result.payload.map((row) => row.serviceAccountId))].forEach(refreshLogsFlag);
}

async function storeTransactionLog(device, row, payload) {
  const lines = payload?.lines || [];
  const body = lines.map((line) => line.text || "").join("\n");
  if (!payload?.found || !body) {
    return;
  }
  const key = transactionKey(row);
  const record = {
    serviceAccountId: device.serviceAccountId,
    transactionKey: key,
    transactionId: row.immediate?.transactionId || null,
    clockTime: clockForRow(row) || null,
    logFileName: payload.logFileName || null,
    lineStart: payload.lineStart ?? null,
    lineEnd: payload.lineEnd ?? null,
    lineCount: lines.length,
    body,
    flowJson: payload.flow ? JSON.stringify(payload.flow) : null
  };
  rememberTransaction(record);
  const scope = flowScope();
  await deskFetch("/api/desk/transaction-logs", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      operator: scope.operator,
      network: scope.network,
      ...record
    })
  });
  refreshLogsFlag(device.serviceAccountId);
}

async function captureDeviceSlices(device) {
  if (!device?.localPath) {
    return;
  }
  const rows = needsIpRows().filter((row) => sameAccount(row.immediate?.serviceAccountId, device.serviceAccountId));
  for (const row of rows) {
    await fetchAndStoreSlice(device, row);
  }
  refreshLogsFlag(device.serviceAccountId);
}

function flowScope() {
  if (currentView !== "flow") {
    return { operator: deskOperator || "OSETH", network: deskOperator === "OASA" ? deskNetwork : null };
  }
  const operator = importProfile === "OASA" ? "OASA" : (importProfile === "DEVICE" ? (entryOperator || "OSETH") : "OSETH");
  return { operator, network: operator === "OASA" ? (entryNetwork || deskNetwork || "METRO") : null };
}

function applyStoredProgress(row) {
  const current = progressFor(row.serviceAccountId);
  current.ipMatched = current.ipMatched || Boolean(row.ipMatched);
  current.logsDownloaded = current.logsDownloaded || Boolean(row.logsDownloaded);
  current.errorReported = current.errorReported || Boolean(row.errorReported);
  current.findingsReady = current.findingsReady || Boolean(row.findingsReady);
  current.errorKind = current.errorKind || row.errorKind || "";
  current.errorNote = current.errorNote || row.errorNote || "";
}

let progressLoadToken = 0;
async function loadFlowProgress() {
  const token = ++progressLoadToken;
  const scope = flowScope();
  const network = scope.network ? `&network=${encodeURIComponent(scope.network)}` : "";
  const result = await deskFetch(`/api/desk/progress?operator=${encodeURIComponent(scope.operator)}${network}`);
  if (token !== progressLoadToken) {
    return;
  }
  if (Array.isArray(result.payload)) {
    result.payload.forEach(applyStoredProgress);
  }
  await loadStoredTransactions();
  if (token !== progressLoadToken) {
    return;
  }
  if (currentView === "flow" && currentStep === 1 && devices.length) {
    if (importProfile === "OASA") {
      renderOasaScreen();
    } else if (importProfile === "DEVICE") {
      renderDeviceScreen();
    } else {
      renderScreen();
    }
  }
}

function kindCode(value) {
  const text = String(value || "");
  const known = ERROR_KINDS.find(([code, label]) => code === text || label === text);
  if (known) {
    return known[0];
  }
  const labels = {
    "Εκτυπωτής": "printer",
    "Αναγνώστης κάρτας": "card_reader",
    "Δίκτυο": "network",
    "Ρεύμα": "power"
  };
  return labels[text] || (text ? "other" : "");
}

function markDeviceProgress(id, patch) {
  const current = progressFor(id);
  const wasReported = current.errorReported;
  Object.assign(current, patch);
  if (patch.errorKind) {
    current.errorKind = kindCode(patch.errorKind) || patch.errorKind;
  }
  saveDeviceProgress(id);
  if (!wasReported && current.errorReported && current.errorKind) {
    postFlowError(id, current.errorKind, current.errorNote);
  }
  paintProgress(id);
}

function saveDeviceProgress(id) {
  const current = progressFor(id);
  const scope = flowScope();
  deskFetch("/api/desk/progress", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      operator: scope.operator,
      network: scope.network,
      serviceAccountId: id,
      ipMatched: current.ipMatched,
      logsDownloaded: current.logsDownloaded,
      errorReported: current.errorReported,
      findingsReady: current.findingsReady,
      errorKind: current.errorKind || null,
      errorNote: current.errorNote || null
    })
  });
}

function postFlowError(serviceAccountId, errorKind, note) {
  const scope = flowScope();
  deskFetch("/api/desk/errors", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      operator: scope.operator,
      network: scope.network,
      serviceAccountId,
      errorKind,
      note: note || null,
      occurredOn: todayInput()
    })
  });
}

function progressBoxes(id, logsPercent = null) {
  const progress = viewProgress(id);
  const items = [["IP", progress.ipMatched], ["Logs", progress.logsDownloaded], ["Report", progress.errorReported], ["Πόρισμα", progress.findingsReady]];
  return `<span class="progress-boxes" data-progress="${escapeHtml(id)}">${items.map(([label, on]) => {
    const asked = label === "Logs" && logsPercent !== null && logsPercent !== undefined;
    const pct = asked ? Math.max(0, Math.min(100, Math.round(Number(logsPercent) || 0))) : 0;
    const logsDone = label === "Logs" && (on || pct >= 100);
    const filling = label === "Logs" && !logsDone && asked;
    const style = filling ? ` style="--fill:${pct}%"` : "";
    const mark = label === "Logs" ? ` data-log-fill="${escapeHtml(id)}"` : "";
    const cls = `progress-box${on && !logsDone ? " on" : ""}${logsDone ? " logs-done" : ""}${filling ? " logs-fill" : ""}`;
    return `<span class="${cls}"${style}${mark} title="${escapeHtml(t(label))}"><span class="progress-box-label">${escapeHtml(t(label))}</span></span>`;
  }).join("")}</span>`;
}

function paintProgress(id) {
  const html = progressBoxes(id, currentStep === 3 ? logPercentFor(id) : null);
  document.querySelectorAll(".progress-boxes").forEach((box) => {
    if (box.dataset.progress === id) {
      box.outerHTML = html;
    }
  });
}

function workingDevices() {
  if (deviceWorkflowActive) {
    const id = activeServiceAccountId();
    return devices.filter((device) => device.serviceAccountId === id);
  }
  if (batchMode) {
    return devices.filter((device) => batchSelection.has(device.serviceAccountId));
  }
  return devices.filter((device) => !deviceIsComplete(device.serviceAccountId));
}

function toggleBatchDevice(id, checked) {
  if (checked) {
    batchSelection.add(id);
  } else {
    batchSelection.delete(id);
  }
  const logsButton = document.querySelector("#to-logs");
  if (logsButton) {
    logsButton.disabled = !workingDevices().some((device) => hasDeviceLog(device) || readyToDownload(device));
  }
  paintReportActions();
}

function batchCheck(device) {
  if (deviceWorkflowActive || deviceIsComplete(device.serviceAccountId)) {
    return "";
  }
  if (!batchMode && currentStep !== 1) {
    return "";
  }
  const checked = batchSelection.has(device.serviceAccountId) ? "checked" : "";
  return `<label class="batch-check"><input type="checkbox" ${checked} onchange="toggleBatchDevice('${escapeHtml(device.serviceAccountId)}', this.checked)"></label>`;
}

function startBatchWorkflow() {
  const incomplete = devices.filter((device) => !deviceIsComplete(device.serviceAccountId));
  if (!incomplete.length) {
    setStatus(t("Όλες οι συσκευές έχουν ολοκληρωθεί."));
    return;
  }
  const chosen = incomplete.filter((device) => batchSelection.has(device.serviceAccountId));
  const list = chosen.length ? chosen : incomplete;
  batchSelection = new Set(list.map((device) => device.serviceAccountId));
  batchMode = true;
  deviceWorkflowActive = false;
  selectedInvestigationDeviceId = null;
  selectedServiceAccountId = null;
  findingsDeviceIds = null;
  currentStep = 2;
  currentView = "flow";
  renderApp();
}

function startIndividualWorkflow() {
    deviceWorkflowActive = true;
    selectedInvestigationDeviceId = null;
    selectedServiceAccountId = null;

    setStatus("Επίλεξε τη συσκευή που θέλεις να διαχειριστείς.");

    renderScreen();
}

function returnToDeviceList() {
    selectedInvestigationDeviceId = null;
    selectedServiceAccountId = null;
    deviceWorkflowActive = false;

    currentStep = 1;
    currentView = "flow";

    renderApp();
}

function activeServiceAccountId() {
  if (!deviceWorkflowActive) {
    return null;
  }
  if (selectedServiceAccountId) {
    return selectedServiceAccountId;
  }
  return investigationDevices.find((item) => item.id === selectedInvestigationDeviceId)?.serviceAccountId || null;
}

function selectListedDevice(serviceAccountId) {
  const sourceDevice = devices.find((item) => item.serviceAccountId === serviceAccountId);
  if (!sourceDevice) {
    return;
  }
  if (deviceIsComplete(serviceAccountId)) {
    setStatus(t("Η συσκευή έχει ολοκληρωθεί."));
    return;
  }
  batchMode = false;
  selectedServiceAccountId = serviceAccountId;
  selectedInvestigationDeviceId = investigationDevices.find((item) => item.serviceAccountId === serviceAccountId)?.id || null;
  deviceWorkflowActive = true;
  currentStep = 2;
  reachedIps = true;
  currentView = "flow";
  renderApp();
}

function selectInvestigationDevice(deviceId) {
  const device = investigationDevices.find((item) => item.id === deviceId);
  if (device) {
    selectListedDevice(device.serviceAccountId);
  }
}

function deviceWorkList() {
  if (!devices.length) {
    return "";
  }
  return `
    <h2 class="screen-next">${t("Συσκευές ·") } ${devices.length}</h2>
    <p class="hint">${t("Τα τέσσερα κουτάκια είναι η αντιστοίχιση IP, τα logs, το error report και το πόρισμα. Τσέκαρε όσες θέλεις να προχωρήσουν μαζί.")}</p>
    <div class="device-list">
      ${devices.map((device) => {
        const place = device.station || device.stationName || "";
        const detail = [mobilityLabel(device.mobility), place].filter(Boolean).join(" · ");
        const complete = deviceIsComplete(device.serviceAccountId);
        return `
          <div class="device-pick-row${complete ? " device-done" : ""}">
            ${batchCheck(device)}
            ${complete ? `
              <div class="device-pick">
                <strong class="mono">${escapeHtml(device.serviceAccountId)}</strong>
                <span>${t("Ολοκληρώθηκε")}</span>
              </div>` : `
              <button type="button" class="device-pick" onclick="selectListedDevice('${escapeHtml(device.serviceAccountId)}')">
                <strong class="mono">${escapeHtml(device.serviceAccountId)}</strong>
                <span>${escapeHtml(detail)}</span>
              </button>`}
            ${progressBoxes(device.serviceAccountId)}
          </div>`;
      }).join("")}
    </div>
    <div class="actions">
      <button type="button" class="primary" onclick="startBatchWorkflow()">${t("Όλες μαζί")}</button>
    </div>`;
}


function renderScreen() {
    const yesType03 = rowsByDisposition("AutomaticYes")
        .filter((row) => resultCode(row) === "03");

    const yesTwoCents = rowsByDisposition("AutomaticYes")
        .filter((row) => resultCode(row) !== "03");

    const pending = needsIpRows();

    const excludedId = rowsByDisposition("ExcludedInvalidServiceAccount");
    const excludedType = rowsByDisposition("ExcludedType04");

    const other = rowsByDisposition("Unclassified");

    const excluded = excludedId.length + excludedType.length;

    categories.hidden = false;

    categories.innerHTML = categoryBoard(pending.length, [
      ["yes", yesType03.length, "Τύπος 03 · YES"],
      ["yes", yesTwoCents.length, "Τύπος 02 · 0,02 € · YES"],
      ["out", excluded, "Εκτός"]
    ]);

    selection.hidden = false;

    selection.innerHTML = `
    ${deviceWorkList()}
    <div class="optional-tables">
      ${pending.length ? `
        <details>
          <summary>${t("Προς διερεύνηση")} · ${pending.length}</summary>
          ${screenTable(pending, false)}
        </details>
      ` : ""}

      <details>
        <summary>${t("Τύπος 03 ·")} ${yesType03.length}</summary>
        ${yesType03.length
              ? screenTable(yesType03, true)
              : `<p>${t("Καμία γραμμή.")}</p>`}
      </details>

      <details>
        <summary>${t("Τύπος 02 με ποσό 0,02 ·")} ${yesTwoCents.length}</summary>
        ${yesTwoCents.length
              ? screenTable(yesTwoCents, true)
              : `<p>${t("Καμία γραμμή.")}</p>`}
      </details>

      <details>
        <summary>${t("Εξαιρέσεις ·")} ${excluded}</summary>
        <p>
          ${t("Άκυρο ServiceAccountID (όχι CTVM και 8 ψηφία):")}
          ${excludedId.length}.
          ${t("Τύπος 04:")} ${excludedType.length}.
        </p>
        ${excluded
              ? screenTable([...excludedId, ...excludedType], false)
              : ""}
      </details>

      ${other.length ? `
        <details>
          <summary>${t("Χωρίς κανόνα ·")} ${other.length}</summary>
          <p>${t("Τύπος 01 και ό,τι άλλο δεν είναι 02, 03 ή 04 μένει εδώ. Δεν γίνεται YES και δεν πάει σε IP.")}</p>
          ${screenTable(other, false)}
        </details>
      ` : ""}
    </div>
    ${resultsBack()}
  `;
}


function screenTable(rows, showDecision) {
  const headers = ["ServiceAccountID", t("Τύπος"), "Amount", t("Λόγος"), "TransactionID"];
  if (showDecision) {
    headers.push(t("Απόφαση"));
  }
  return renderTable(
    headers,
    rows.map((row) => {
      const cells = [
        row.immediate.serviceAccountId || "",
        row.immediate.eticketTransactionResult || "",
        row.immediate.amount ?? "",
        t(row.screenReason || ""),
        row.immediate.transactionId || ""
      ];
      if (showDecision) {
        cells.push(row.decision || "");
      }
      return cells;
    })
  );
}

async function goToStep(step) {
  if ((step === 2 || step === 3) && devices.length === 0) {
    return;
  }
  if (step === 4 && devices.length === 0 && !reachedDiagnosis) {
    return;
  }
  if ((step === 3 || step === 4) && !reachedIps && !workingDevices().some((device) => hasDeviceLog(device))) {
    return;
  }
  if (workingDevices().some((device) => hasDeviceLog(device))) {
    reachedIps = true;
  }
  if (step === 4 && !reachedLogs) {
    return;
  }
  if (step === 4 && !logsOnHand() && !reachedDiagnosis) {
    return;
  }
  if (step === 5 && !canOpenFindings()) {
    return;
  }
  if (step === 5) {
    const going = workingDevices().filter((device) => {
      const progress = progressFor(device.serviceAccountId);
      return progress.errorReported && progress.logsDownloaded;
    });
    findingsDeviceIds = going.length ? new Set(going.map((device) => device.serviceAccountId)) : null;
    going.forEach((device) => markDeviceProgress(device.serviceAccountId, { findingsReady: true }));
  }
  if (step === 2 || step === 3) {
    await mergeCachedIps();
    reachedIps = true;
  }
  if (step >= 3) {
    reachedLogs = true;
  }
  if (step >= 4) {
    reachedDiagnosis = true;
  }
  currentStep = step;
  currentView = "flow";
  renderApp();
}

function renderApp() {
  document.querySelectorAll("[data-db]").forEach((link) => {
    link.classList.toggle("active", currentView === link.dataset.db);
  });

  if (currentView !== "flow") {
    const copy = databaseCopy(currentView);
    kicker.textContent = copy.kicker;
    stageTitle.textContent = copy.title;
    stageLede.textContent = copy.lede;
    stageLede.hidden = !copy.lede;
    stepExcel.hidden = true;
    stepIps.hidden = true;
    stepDownload.hidden = true;
    stepDiagnosis.hidden = true;
    stepProcess.hidden = true;
    dbView.hidden = false;
    renderPipeline();
    renderDatabase();
    return;
  }

  const copy = stageCopy();
  kicker.textContent = copy.kicker;
  stageTitle.textContent = copy.title;
  stageLede.textContent = copy.lede;
  stageLede.hidden = !copy.lede;
  dbView.hidden = true;
  stepExcel.hidden = currentStep !== 1;
  stepIps.hidden = currentStep !== 2;
  stepDownload.hidden = currentStep !== 3;
  stepDiagnosis.hidden = currentStep !== 4;
  stepProcess.hidden = currentStep !== 5;
  renderPipeline();
  if (currentStep === 2) {
    renderIps();
  }
  if (currentStep === 3) {
    renderDownload();
  }
  if (currentStep === 4) {
    renderDiagnosis();
  }
  if (currentStep === 5) {
    renderProcess();
  }
}

function stageCopy() {
  if (currentStep !== 1) {
    return stepCopy(currentStep);
  }
  if (importProfile === "OASA" && importedRows.length) {
    return {
      ...stepCopy(1),
      title: t("Αρχείο ΟΑΣΑ"),
      lede: ""
    };
  }
  if (importProfile === "DEVICE" && importedRows.length) {
    return {
      ...stepCopy(1),
      title: t("Μία συσκευή"),
      lede: ""
    };
  }
  return stepCopy(1);
}

function renderPipeline() {
  document.querySelectorAll(".pipeline li").forEach((item) => {
    const step = Number(item.dataset.step);
    item.classList.toggle("active", currentView === "flow" && step === currentStep);
    item.classList.toggle("done", currentView === "flow" && step < currentStep);
    const button = item.querySelector(".pipeline-btn");
    const locked = (step === 2 && devices.length === 0)
      || (step === 3 && !reachedIps)
      || (step === 4 && (!reachedLogs || (!logsOnHand() && !reachedDiagnosis) || (devices.length === 0 && !reachedDiagnosis)))
      || (step === 5 && !canOpenFindings());
    button.disabled = locked;
  });
}

async function openDatabase(section) {
  currentView = section;
  deskOperator = null;
  deskNetwork = null;
  deskMobility = null;
  generalMode = null;
  errorView = null;
  deskCaseFocus = null;
  deskResultLines = null;
  renderApp();
}

let deskRenderToken = 0;

async function renderDatabase() {
  const token = ++deskRenderToken;
  const connection = document.querySelector("#db-connection");
  const isConnection = currentView === "connection";
  connection.hidden = !isConnection;
  dbBody.hidden = isConnection;
  if (isConnection) {
    return;
  }
  if (currentView === "errors") {
    await renderErrorReports(token);
  } else if (currentView === "ips") {
    await renderCtvmIps(token);
  } else if (currentView === "general") {
    await renderExcelArchive(token);
  }
}

const ERROR_KINDS = [
  ["restart", "Restart"],
  ["printer", "Not Operational Printer"],
  ["database_error", "Database error"],
  ["customer_mistake", "Mistake of a customer"],
  ["card_reader", "Card reader"],
  ["network", "Network"],
  ["power", "Power"],
  ["amount_mismatch", "Amount mismatch"],
  ["other", "Other"]
];

function errorKindLabel(code) {
  return ERROR_KINDS.find(([kind]) => kind === code)?.[1] || code || "";
}

function registrationsLabel(count) {
  return count === 1 ? "1 καταχώρηση" : `${count} καταχωρήσεις`;
}

function todayInput() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

function isOasaFlow() {
  return importProfile === "OASA" || (importProfile === "DEVICE" && entryOperator === "OASA");
}

function scopePlace() {
  if (deskOperator === "OSETH") {
    return "OSETH";
  }
  return deskNetwork ? `OASA / ${deskNetwork}` : "OASA";
}

function folderCard(attr, title, meta) {
  return `<button type="button" class="result-card" ${attr}><strong>${escapeHtml(title)}</strong><p class="result-meta">${escapeHtml(meta)}</p></button>`;
}

function deskCrumb() {
  const parts = [];
  if (deskOperator) {
    parts.push(deskOperator);
  }
  if (deskOperator === "OASA" && deskNetwork) {
    parts.push(deskNetwork);
  }
  if (currentView === "ips" && deskMobility === "mobile") {
    parts.push("Mobile");
  }
  if (currentView === "ips" && deskMobility === "static") {
    parts.push("Static");
  }
  if (currentView === "general" && generalMode === "exceptions") {
    parts.push("Daily Exceptions");
  }
  if (currentView === "general" && generalMode === "devices") {
    parts.push("Devices");
  }
  if (currentView === "errors" && errorView === "device") {
    parts.push("Κατά συσκευή");
  }
  if (currentView === "errors" && errorView === "kind") {
    parts.push("Κατά τύπο σφάλματος");
  }
  return parts.join(" / ");
}

function deskAtContent() {
  if (!deskOperator) {
    return false;
  }
  if (deskOperator === "OASA" && !deskNetwork) {
    return false;
  }
  if (currentView === "ips" && deskOperator === "OSETH" && !deskMobility) {
    return false;
  }
  if (currentView === "general" && generalMode !== "exceptions" && generalMode !== "devices") {
    return false;
  }
  if (currentView === "general" && generalMode === "exceptions" && deskNetwork === "TRAM") {
    return false;
  }
  if (currentView === "errors" && errorView !== "device" && errorView !== "kind") {
    return false;
  }
  return true;
}

function networkCards() {
  const pickingDevices = currentView === "general" && generalMode === "devices";
  const tram = folderCard('data-desk-network="TRAM"', "TRAM", pickingDevices ? t("Κάθε συσκευή χωριστά") : (currentView === "general" ? t("Devices") : t("Οι συσκευές")));
  const metro = folderCard('data-desk-network="METRO"', "METRO", pickingDevices ? t("Κάθε συσκευή χωριστά") : (currentView === "general" ? t("Daily Exceptions και Devices") : t("Οι συσκευές")));
  return currentView === "general" ? `${metro}${tram}` : `${tram}${metro}`;
}

function deskBack() {
  if (!deskOperator) {
    return "";
  }
  return `<div class="actions actions-back"><button type="button" class="desk-up" data-desk-up="1">${t("Πίσω")}</button></div>`;
}

function renderDeskFolders() {
  if (!deskOperator && currentView === "general") {
    return `
      <div class="categories">
        ${folderCard('data-desk-shelf="oseth-excel"', "Oseth excel", t("Daily Exceptions"))}
        ${folderCard('data-desk-shelf="oasa-excel"', "Oasa excel", t("Daily Exceptions του METRO"))}
        ${folderCard('data-desk-shelf="oseth-devices"', "Devices Oseth", t("Κάθε συσκευή χωριστά"))}
        ${folderCard('data-desk-shelf="oasa-devices"', "Devices Oasa", t("TRAM και METRO"))}
      </div>`;
  }
  if (!deskOperator && currentView === "errors") {
    return `
      <div class="categories">
        ${folderCard('data-error-shelf="oseth-device"', t("Κατά συσκευή OSETH"), t("Κάθε καταχώρηση πάνω στη συσκευή"))}
        ${folderCard('data-error-shelf="oseth-kind"', t("Κατά τύπο σφάλματος OSETH"), t("Οι συσκευές με το ίδιο πρόβλημα"))}
        ${folderCard('data-error-shelf="oasa-device"', t("Κατά συσκευή OASA"), t("TRAM και METRO"))}
        ${folderCard('data-error-shelf="oasa-kind"', t("Κατά τύπο σφάλματος OASA"), t("TRAM και METRO"))}
      </div>`;
  }
  if (!deskOperator) {
    return `
      <div class="categories">
        ${folderCard('data-desk-operator="OSETH"', "OSETH", t("Οι συσκευές"))}
        ${folderCard('data-desk-operator="OASA"', "OASA", t("TRAM και METRO"))}
      </div>`;
  }
  if (deskOperator === "OASA" && !deskNetwork) {
    return `
      <p class="scope-current">OASA</p>
      <div class="categories">
        ${networkCards()}
      </div>`;
  }
  if (currentView === "ips" && deskOperator === "OSETH" && !deskMobility) {
    return `
      <p class="scope-current">OSETH</p>
      <div class="categories">
        ${folderCard('data-desk-mobility="mobile"', "Mobile", t("Κινητά"))}
        ${folderCard('data-desk-mobility="static"', "Static", t("Σταθερά"))}
      </div>`;
  }
  return `<p class="scope-current">${escapeHtml(deskCrumb())}</p>`;
}

function syncEntryNetwork() {
  if (deviceNetwork) {
    deviceNetwork.hidden = deviceOperator.value !== "OASA";
  }
}

function syncDeviceSearch() {
  const mode = deviceEntry.querySelector("#device-search-mode").value;
  const service = deviceEntry.querySelector("#device-log-service").value;
  const range = mode === "range";
  const clock = mode === "transaction" && service === "middleware";
  deviceEntry.querySelector("#device-log-date").hidden = range;
  deviceEntry.querySelector("#device-clock").hidden = !clock;
  deviceEntry.querySelector("#device-range-from").hidden = !range;
  deviceEntry.querySelector("#device-range-until").hidden = !range;
  deviceEntry.querySelector("#device-grep").hidden = !range;
}


function deskQuery() {
  const network = deskOperator === "OASA" ? `&network=${deskNetwork}` : "";
  return `operator=${deskOperator}${network}`;
}

function deskScopeBody(extra) {
  return {
    operator: deskOperator,
    network: deskOperator === "OASA" ? deskNetwork : null,
    ...extra
  };
}

async function deskFetch(url, options) {
  try {
    const response = await fetch(url, options);
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      return { error: payload.message || "Η MySQL δεν είναι συνδεδεμένη.", payload };
    }
    return { error: null, payload };
  } catch {
    return { error: "Η MySQL δεν απάντησε.", payload: null };
  }
}

async function postDeskCase(body) {
  const result = await deskFetch("/api/desk/cases", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  if (!result.error && result.payload?.id) {
    activeCaseId = result.payload.id;
  }
  return result;
}

async function fileOasaCase(network) {
  if (network !== "METRO") {
    setStatus("Το τραμ δεν παίρνει Excel. Το αρχείο ΟΑΣΑ μπαίνει στα Daily Exceptions του METRO.");
    return;
  }
  deskOperator = "OASA";
  deskNetwork = network;
  generalMode = "exceptions";
  const lines = importedRows
    .filter((row) => row.disposition === "NeedsIp" || row.disposition === "AutomaticYes")
    .map((row) => ({
      rowNumber: row.rowNumber,
      serviceAccountId: row.immediate?.serviceAccountId,
      resultCode: row.statusCode || row.immediate?.eticketTransactionResult,
      decision: row.decision,
      transactionId: row.immediate?.transactionId,
      transactionDate: row.immediate?.transactionDate,
      rrn: row.immediate?.rrn || null,
      amount: row.immediate?.amount,
      faultType: row.statusCode || null,
      terminalCode: row.oasaTerminal || null,
      stationName: row.stationName || null
    }));
  const result = await postDeskCase({
    operator: "OASA",
    network,
    origin: "excel",
    fileName,
    lines
  });
  setStatus(result.error || (result.payload?.alreadyStored
    ? t("Αυτό το Excel υπάρχει ήδη.")
    : `Το αρχείο μπήκε στο General ΟΑΣΑ ${network}.`));
}

async function patchDeskCase(id, fields) {
  await deskFetch(`/api/desk/cases/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(deskScopeBody(fields))
  });
}

async function patchDeskLine(id, fields) {
  return await deskFetch(`/api/desk/lines/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(deskScopeBody(fields))
  });
}

function noteDeskLogs(serviceAccountId) {
  activeCaseLines
    .filter((line) => line.serviceAccountId === serviceAccountId && !line.logsDownloaded)
    .forEach((line) => {
      line.logsDownloaded = true;
      patchDeskLine(line.id, { logsDownloaded: true, hasInvestigationStatus: true, investigationStatus: "logs" });
    });
}

async function resumeDeskCase(caseId) {
  const result = await deskFetch(`/api/desk/lines?${deskQuery()}&caseId=${caseId}`);
  const lines = Array.isArray(result.payload) ? result.payload : [];
  if (!lines.length) {
    return;
  }
  activeCaseId = caseId;
  activeCaseLines = lines;
  fileName = lines[0].fileName || lines[0].serviceAccountId || "";
  importProfile = lines[0].origin === "device" ? "DEVICE" : deskOperator;
  importedRows = lines.map((line) => ({
    rowNumber: line.rowNumber,
    mobility: classifyMobility(line.serviceAccountId),
    disposition: line.decision === "YES" ? "AutomaticYes" : "NeedsIp",
    decision: line.decision === "YES" || line.decision === "NO" ? line.decision : null,
    screenReason: line.faultType || "Από το General.",
    operator: deskOperator === "OASA" ? "OASA" : "OSETH",
    immediate: {
      serviceAccountId: line.serviceAccountId,
      amount: line.amount,
      eticketTransactionResult: line.resultCode,
      transactionId: line.transactionId,
      transactionDate: line.transactionDate,
      rrn: line.rrn || null
    }
  }));
  currentView = "flow";
  reachedIps = true;
  reachedLogs = true;
  reachedDiagnosis = true;
  reportReady = true;
  lastFindings = [];
  refreshDevices();
  if (devices.length) {
    await goToStep(2);
    return;
  }
  currentStep = 5;
  renderApp();
}

async function linesForDeviceDay(caseId, serviceAccountId, day) {
  const result = await deskFetch(`/api/desk/lines?${deskQuery()}&caseId=${encodeURIComponent(caseId)}`);
  const lines = Array.isArray(result.payload) ? result.payload : [];
  return lines.filter((line) => line.serviceAccountId === serviceAccountId && lineDay(line) === day);
}

async function showDeskResult(caseId, serviceAccountId, day) {
  const progressResult = await deskFetch(`/api/desk/progress?${deskQuery()}`);
  if (Array.isArray(progressResult.payload)) {
    progressResult.payload.forEach(applyStoredProgress);
  }
  deskResultLines = await linesForDeviceDay(caseId, serviceAccountId, day);
  renderDatabase();
}

async function continueDeskDevice(caseId, serviceAccountId, day) {
  const progressResult = await deskFetch(`/api/desk/progress?${deskQuery()}`);
  if (Array.isArray(progressResult.payload)) {
    progressResult.payload.forEach(applyStoredProgress);
  }
  if (deviceIsComplete(serviceAccountId)) {
    await showDeskResult(caseId, serviceAccountId, day);
    return;
  }
  const lines = await linesForDeviceDay(caseId, serviceAccountId, day);
  if (!lines.length) {
    return;
  }
  activeCaseId = caseId;
  activeCaseLines = lines;
  fileName = lines[0].fileName || serviceAccountId;
  importProfile = deskOperator === "OASA" ? "OASA" : "OSETH";
  entryOperator = deskOperator || "OSETH";
  entryNetwork = deskOperator === "OASA" ? deskNetwork : null;
  importedRows = lines.map((line) => ({
    rowNumber: line.rowNumber,
    mobility: classifyMobility(line.serviceAccountId),
    disposition: "NeedsIp",
    decision: line.decision === "YES" || line.decision === "NO" ? line.decision : null,
    screenReason: line.faultType || "Από τη βάση.",
    operator: entryOperator,
    oasaTerminal: line.terminalCode || null,
    stationName: line.stationName || null,
    immediate: {
      serviceAccountId: line.serviceAccountId,
      amount: line.amount,
      eticketTransactionResult: line.resultCode,
      transactionId: line.transactionId,
      transactionDate: line.transactionDate,
      rrn: line.rrn || null
    }
  }));
  refreshDevices();
  batchMode = false;
  selectedServiceAccountId = serviceAccountId;
  deviceWorkflowActive = true;
  const progress = viewProgress(serviceAccountId);
  reachedIps = progress.ipMatched;
  reachedLogs = progress.logsDownloaded;
  reachedDiagnosis = progress.errorReported;
  reportReady = progress.errorReported;
  reportChecked = progress.errorReported;
  reportManual = false;
  const step = !progress.ipMatched ? 2 : !progress.logsDownloaded ? 3 : !progress.errorReported ? 4 : 5;
  await goToStep(step);
}

async function renderErrorReports(token = deskRenderToken) {
  if (!deskAtContent()) {
    dbBody.innerHTML = `<h2>Error reports</h2>${renderDeskFolders()}${deskBack()}`;
    return;
  }
  dbBody.innerHTML = `<h2>Error reports</h2>${renderDeskFolders()}<p class="hint">${t("Φορτώνεται...")}</p>`;
  const result = await deskFetch(`/api/desk/errors?${deskQuery()}`);
  if (token !== deskRenderToken) {
    return;
  }
  const rows = Array.isArray(result.payload) ? result.payload : [];
  const progressResult = await deskFetch(`/api/desk/progress?${deskQuery()}`);
  const progressRows = Array.isArray(progressResult.payload) ? progressResult.payload : [];
  progressRows.forEach(applyStoredProgress);
  const missingReport = progressRows.filter((row) => row.findingsReady && !row.errorReported);
  if (token !== deskRenderToken) {
    return;
  }
  const hint = result.error || (errorView === "kind"
    ? "Κάθε γραμμή είναι μία συσκευή με αυτό το σφάλμα, και η ημερομηνία της καταχώρησης. Η ίδια συσκευή ξαναφαίνεται αν το σφάλμα καταχωρήθηκε δεύτερη φορά."
    : "Κάθε γραμμή είναι μία καταχώρηση. Δύο γραμμές στην ίδια συσκευή σημαίνουν δύο καταχωρήσεις σφάλματος.");
  dbBody.innerHTML = `
    <h2>Error reports</h2>
    ${renderDeskFolders()}
    <p class="hint">${escapeHtml(hint)}</p>
    <form class="catalog-form" onsubmit="return addErrorEntry(event)">
      <label>CTVM <input name="serviceAccountId" placeholder="CTVM36246554" required></label>
      <label>Τύπος σφάλματος
        <select name="errorKind">
          ${ERROR_KINDS.map(([code, label]) => `<option value="${code}">${escapeHtml(label)}</option>`).join("")}
        </select>
      </label>
      <label>Ημερομηνία <input name="occurredOn" class="day-input" inputmode="numeric" placeholder="dd/mm/yyyy" value="${formatFileDay(todayInput())}" required></label>
      <button type="submit">Καταχώρηση</button>
    </form>
    <p id="error-entry-status" class="hint"></p>
    ${missingReport.map((row) => `
      <form class="catalog-form" onsubmit="return saveOtherError(event, '${escapeHtml(row.serviceAccountId)}')">
        <p class="hint">${escapeHtml(row.serviceAccountId)} · ${t("Έχει πόρισμα και δεν έχει error report.")}</p>
        ${progressBoxes(row.serviceAccountId)}
        <label>${t("ποιο είναι το σφάλμα")} <input name="note" required></label>
        <button type="submit">${t("Other")}</button>
      </form>`).join("")}
    ${result.error ? "" : (rows.length ? (errorView === "kind" ? renderErrorsByKind(rows) : renderErrorsByDevice(rows)) : `<p class="hint">Καμία καταχώρηση ακόμη μέσα στο ${scopePlace()}.</p>`)}
    ${deskBack()}
  `;
}

async function addErrorEntry(event) {
  event.preventDefault();
  const data = new FormData(event.target);
  const id = String(data.get("serviceAccountId") || "").trim().toUpperCase();
  const errorKind = String(data.get("errorKind") || "");
  const occurredOn = isoFromDisplay(data.get("occurredOn"));
  if (!occurredOn) {
    if (status) {
      status.textContent = t("Γράψε την ημερομηνία ως dd/mm/yyyy.");
    }
    return false;
  }
  const status = document.querySelector("#error-entry-status");
  if (!/^CTVM\d{8}$/.test(id)) {
    if (status) {
      status.textContent = "Το CTVM πρέπει να είναι CTVM και 8 ψηφία.";
    }
    return false;
  }
  const result = await deskFetch("/api/desk/errors", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(deskScopeBody({ serviceAccountId: id, errorKind, occurredOn }))
  });
  if (result.error) {
    if (status) {
      status.textContent = result.error;
    }
    return false;
  }
  renderErrorReports();
  return false;
}

function renderErrorsByDevice(rows) {
  const groups = new Map();
  rows.forEach((row) => {
    const id = row.serviceAccountId || "—";
    const group = groups.get(id) || [];
    group.push(row);
    groups.set(id, group);
  });
  return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([id, entries]) => `
    <details open>
      <summary class="mono">${escapeHtml(id)} · ${escapeHtml(registrationsLabel(entries.length))} ${progressBoxes(id)}</summary>
      <div class="table-wrap desk-table">
        <table>
          <thead><tr><th>Ημερομηνία</th><th>Τύπος σφάλματος</th></tr></thead>
          <tbody>
            ${entries.map((entry) => `
              <tr>
                <td>${escapeHtml(formatFileDay(entry.occurredOn))}</td>
                <td>${escapeHtml(errorKindLabel(entry.errorKind))}${entry.note ? ` · ${escapeHtml(entry.note)}` : ""}</td>
              </tr>`).join("")}
          </tbody>
        </table>
      </div>
    </details>
  `).join("");
}

function renderErrorsByKind(rows) {
  return ERROR_KINDS.map(([code, label]) => {
    const entries = rows.filter((row) => row.errorKind === code);
    if (!entries.length) {
      return "";
    }
    return `
      <details open>
        <summary>${escapeHtml(label)} · ${escapeHtml(registrationsLabel(entries.length))}</summary>
        <div class="table-wrap desk-table">
          <table>
            <thead><tr><th>CTVM</th><th>Ημερομηνία</th></tr></thead>
            <tbody>
              ${entries.map((entry) => `
                <tr>
                  <td class="mono">${escapeHtml(entry.serviceAccountId || "")}</td>
                  <td>${escapeHtml(formatFileDay(entry.occurredOn))}</td>
                </tr>`).join("")}
            </tbody>
          </table>
        </div>
      </details>`;
  }).join("");
}

function renderFindings(findings) {
  return findings.map((item) => `
    <details ${item.verdict === "LocatedWithErrors" ? "open" : ""}>
      <summary class="mono">${escapeHtml(verdictLabel(item.verdict))} · ${escapeHtml(item.transactionId || "—")} · ${escapeHtml(item.serviceAccountId || "")} · ${item.errorCount || 0} ERROR</summary>
      <p class="hint">${escapeHtml(item.product || "")} · ${escapeHtml(item.rrn || "")} · ${item.amount ?? ""} · ${formatDate(item.transactionDate)} · ${escapeHtml(item.logFileName || "χωρίς log")}${item.lineStart ? ` · γραμμές ${item.lineStart}–${item.lineEnd}` : ""}</p>
      ${item.errors?.length ? renderTable(
        ["Line", "Time", "Logger", "Message"],
        item.errors.map((error) => [error.lineNumber, error.time, error.logger, error.message])
      ) : `<p class="hint">${hintForVerdict(item.verdict)}</p>`}
    </details>
  `).join("");
}

function verdictLabel(value) {
  if (value === "LocatedWithErrors") return "ERROR στη συναλλαγή";
  if (value === "LocatedNoErrors") return "Εντοπίστηκε, χωρίς ERROR";
  if (value === "NotFoundInLog") return "Δεν βρέθηκε στο log";
  return "Χωρίς log";
}

function hintForVerdict(value) {
  if (value === "LocatedNoErrors") return "Η card συναλλαγή του Excel βρέθηκε. Δεν υπάρχουν ERROR σε αυτό το παράθυρο.";
  if (value === "NotFoundInLog") return "Το Transaction ID του Excel δεν βρέθηκε ως card πώληση σε αυτό το log.";
  return "Δεν υπάρχει nlog για αυτή τη συσκευή / ημέρα.";
}

function verdictClass(value) {
  if (value === "LocatedWithErrors") return "verdict-bad";
  if (value === "LocatedNoErrors") return "verdict-ok";
  return "verdict-miss";
}

async function renderCtvmIps(token = deskRenderToken) {
  if (!deskAtContent()) {
    dbBody.innerHTML = `<h2>CTVM IPs</h2>${renderDeskFolders()}${deskBack()}`;
    return;
  }
  const catalog = await fetchJson("/api/devices");
  if (token !== deskRenderToken) {
    return;
  }
  const fromFiles = catalogIpsForScope(Array.isArray(catalog) ? catalog : []);
  paintCtvmIps(fromFiles, null);
  const result = await deskFetch(`/api/desk/ips?${deskQuery()}`);
  if (token !== deskRenderToken) {
    return;
  }
  const fromDesk = Array.isArray(result.payload) ? result.payload : [];
  paintCtvmIps(mergeScopeIps(fromFiles, fromDesk), result.error);
}

function catalogIpsForScope(rows) {
  return rows.filter((row) => ipSourceInScope(row));
}

function ipSourceInScope(row) {
  const source = String(row.source || "");
  const digits = digitsOf(row.serviceAccountId);
  if (deskOperator === "OASA") {
    if (source === "Ips_Oasa_Tram") return deskNetwork === "TRAM";
    if (source === "Ips_Oasa_Metro") return deskNetwork === "METRO";
    return source === "manual" && digits.startsWith("5");
  }
  if (deskMobility === "mobile") {
    return source === "Ips_Mobile" || (source === "manual" && digits.startsWith("4"));
  }
  if (deskMobility === "static") {
    return source === "Ips_TVM360" || (source === "manual" && digits.startsWith("36"));
  }
  return false;
}

function ipSourceLabel(row) {
  const source = String(row.source || "");
  if (source.startsWith("Ips_")) {
    return source;
  }
  const digits = digitsOf(row.serviceAccountId);
  if (digits.startsWith("4")) return "Ips_Mobile";
  if (digits.startsWith("36")) return "Ips_TVM360";
  if (digits.startsWith("5")) return deskNetwork === "TRAM" ? "Ips_Oasa_Tram" : "Ips_Oasa_Metro";
  return source;
}

function mergeScopeIps(fromFiles, fromDesk) {
  const byDigits = new Map(fromFiles.map((row) => [digitsOf(row.serviceAccountId), row]));
  fromDesk.forEach((row) => {
    const key = digitsOf(row.serviceAccountId);
    const current = byDigits.get(key) || {};
    byDigits.set(key, {
      ...current,
      ...row,
      busNo: row.busNo || current.busNo || "",
      terminalCode: row.terminalCode || current.terminalCode || "",
      stationName: row.stationName || current.stationName || ""
    });
  });
  return [...byDigits.values()].sort((a, b) => String(a.serviceAccountId).localeCompare(String(b.serviceAccountId)));
}

function paintCtvmIps(mappings, deskError) {
  const note = deskError
    ? t("Τα JSON είναι εδώ. Η MySQL είναι κλειστή, οπότε φαίνονται οι IP των αρχείων.")
    : t("Οι IP των JSON και ό,τι έχει γραφτεί στη βάση.");
  const listTitle = deskOperator === "OSETH" ? (deskMobility === "mobile" ? "Mobile" : "Static") : (deskNetwork || "IP");
  dbBody.innerHTML = `
    <h2>CTVM IPs</h2>
    ${renderDeskFolders()}
    <p class="hint">${note} ${mappings.length} ${t("συσκευές")}.</p>
    <form id="manual-ip-form" class="catalog-form" onsubmit="return saveManualCatalog(event)">
      <label>CTVM / ServiceAccountID <input name="serviceAccountId" placeholder="CTVM46240918" autocomplete="off" required></label>
      <label>IP <input name="ipAddress" placeholder="10.249.19.21" autocomplete="off" required></label>
      ${deskOperator === "OASA"
        ? `<label>Τερματικό <input name="terminalCode" placeholder="αριθμός" autocomplete="off"></label>
           <label>Σταθμός <input name="stationName" placeholder="όνομα σταθμού" autocomplete="off"></label>`
        : `<label>Όχημα <input name="busNo" placeholder="π.χ. 2216" autocomplete="off"></label>`}
      <button type="submit">Αποθήκευση</button>
    </form>
    <p id="manual-ip-status" class="hint"></p>
    ${deskFold(listTitle, `
      <label class="ip-filter">${t("Αναζήτηση")} <input id="ip-filter" placeholder="CTVM ή IP" oninput="filterIpTable(this.value)"></label>
      <div id="ip-catalog-table">
      ${renderTable(
        deskOperator === "OASA" ? ["CTVM", "IP", "Τερματικό", "Σταθμός", "Τύπος", "Πηγή", "Updated"] : ["CTVM", "IP", "Όχημα", "Τύπος", "Πηγή", "Updated"],
        mappings.map((item) => {
          const source = ipSourceLabel(item);
          return deskOperator === "OASA" ? [
            item.serviceAccountId,
            item.ipAddress,
            item.terminalCode || "",
            item.stationName || "",
            item.mobility,
            source,
            ""
          ] : [
            item.serviceAccountId,
            item.ipAddress,
            item.busNo || "",
            item.mobility,
            source,
            ""
          ];
        })
      )}
      </div>`, false)}
    ${deskBack()}
  `;
}

function filterIpTable(value) {
  const needle = String(value || "").trim().toLowerCase();
  document.querySelectorAll("#ip-catalog-table tbody tr").forEach((row) => {
    row.hidden = needle.length > 0 && !row.innerText.toLowerCase().includes(needle);
  });
}

async function saveManualCatalog(event) {
  event.preventDefault();
  const form = event.target;
  const data = new FormData(form);
  const payload = {
    serviceAccountId: String(data.get("serviceAccountId") || "").trim(),
    ipAddress: String(data.get("ipAddress") || "").trim(),
    busNo: String(data.get("busNo") || "").trim(),
    terminalCode: String(data.get("terminalCode") || "").trim(),
    stationName: String(data.get("stationName") || "").trim()
  };
  const status = document.querySelector("#manual-ip-status");
  const response = await fetch("/api/devices/ip", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  await deskFetch("/api/desk/ips", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(deskScopeBody({
      serviceAccountId: payload.serviceAccountId,
      ipAddress: payload.ipAddress,
      busNo: payload.busNo,
      terminalCode: payload.terminalCode,
      stationName: payload.stationName,
      source: "manual"
    }))
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (status) {
      status.textContent = body.message || "Δεν αποθηκεύτηκε.";
    }
    return false;
  }
  const device = devices.find((item) => digitsOf(item.serviceAccountId) === digitsOf(payload.serviceAccountId));
  if (device) {
    device.ip = payload.ipAddress;
    device.busNo = payload.busNo || device.busNo;
    device.ipSource = "manual";
  }
  const note = body.persisted
    ? "Γράφτηκε στη MySQL (πηγή: manual)."
    : (body.message || "Κρατήθηκε στη συνεδρία. Συνδέσου στη MySQL για μόνιμη αποθήκευση.");
  form.reset();
  await renderCtvmIps();
  const after = document.querySelector("#manual-ip-status");
  if (after) {
    after.textContent = note;
  }
  return false;
}

async function renderExcelArchive(token = deskRenderToken) {
  if (!deskAtContent()) {
    dbBody.innerHTML = `<h2>General</h2>${renderDeskFolders()}${deskBack()}`;
    return;
  }
  dbBody.innerHTML = `<h2>General</h2>${renderDeskFolders()}<p class="hint">${t("Φορτώνεται...")}</p>`;
  const casesResult = generalMode === "exceptions" ? await deskFetch(`/api/desk/cases?${deskQuery()}`) : { payload: [], error: null };
  if (token !== deskRenderToken) {
    return;
  }
  const cases = uniqueExcelCases(Array.isArray(casesResult.payload) ? casesResult.payload : []);
  const focused = generalMode === "exceptions" && deskCaseFocus;
  const linesResult = generalMode === "devices" || focused
    ? await deskFetch(`/api/desk/lines?${deskQuery()}${focused ? `&caseId=${encodeURIComponent(deskCaseFocus)}` : ""}`)
    : { payload: [], error: null };
  const lines = Array.isArray(linesResult.payload) ? linesResult.payload : [];
  const progressResult = await deskFetch(`/api/desk/progress?${deskQuery()}`);
  if (Array.isArray(progressResult.payload)) {
    progressResult.payload.forEach(applyStoredProgress);
  }
  const legacy = deskOperator === "OSETH" && generalMode === "exceptions" ? await fetchJson("/api/imports") : [];
  if (token !== deskRenderToken) {
    return;
  }
  dbBody.innerHTML = `
    <h2>General</h2>
    ${renderDeskFolders()}
    <p class="hint">${casesResult.error || linesResult.error || (deskResultLines
      ? t("Τα αποτελέσματα της συσκευής. Η επεξεργασία έχει κλείσει.")
      : generalMode === "exceptions"
      ? t("Κάθε Excel φαίνεται εδώ. Μπορείς να το αντικαταστήσεις με νέο ανέβασμα ή να το διαγράψεις. Μέσα στο αρχείο διαλέγεις συσκευές για διερεύνηση.")
      : t("Διάλεξε μία ή περισσότερες συσκευές. Τα στοιχεία διορθώνονται και μια συσκευή διαγράφεται από εδώ."))}</p>
    ${generalMode === "devices" ? (Array.isArray(progressResult.payload) ? progressResult.payload : []).filter((row) => row.findingsReady && !row.errorReported).map((row) => `
      <form class="catalog-form" onsubmit="return saveOtherError(event, '${escapeHtml(row.serviceAccountId)}')">
        <p class="hint">${escapeHtml(row.serviceAccountId)} · ${t("Έχει πόρισμα και δεν έχει error report.")}</p>
        <label>${t("ποιο είναι το σφάλμα")} <input name="note" required></label>
        <button type="submit">${t("Other")}</button>
      </form>`).join("") : ""}
    ${deskResultLines ? renderDeskResult(deskResultLines) : (focused ? renderInvestigationList(lines, true) : (generalMode === "exceptions" ? renderDeskFiles(cases) : renderInvestigationList(lines, false)))}
    ${deskOperator === "OSETH" && generalMode === "exceptions" && !focused && !deskResultLines ? renderLegacyFiles(legacy) : ""}
    ${deskResultLines || focused || generalMode === "devices" ? "" : deskBack()}
  `;
  syncDeviceMarks();
}

function deskFold(title, body, open) {
  return `<details class="desk-fold"${open ? " open" : ""}><summary>${escapeHtml(t(title))}</summary>${body}</details>`;
}

function renderDeskFiles(cases) {
  if (!cases.length) {
    return `<p class="hint">Δεν έχει γίνει ακόμη drop μέσα στο ${scopePlace()}.</p>`;
  }
  return deskFold("Excel", `
    <div class="table-wrap desk-table">
      <table>
        <thead>
          <tr>
            <th></th><th>Ημερομηνία</th><th>Όνομα αρχείου</th><th>02</th><th>03</th><th>YES</th><th>NO</th><th>Κατάσταση</th><th></th>
          </tr>
        </thead>
        <tbody>
          ${cases.map((item) => `
            <tr>
              <td><button type="button" data-desk-open="${item.id}">${t("Συσκευές")}</button></td>
              <td>${dayField(`data-case-date="${item.id}"`, item.fileDate)}</td>
              <td>${escapeHtml(item.fileName || "")}</td>
              <td>${item.code02Count}</td>
              <td>${item.code03Count}</td>
              <td>${item.yesCount}</td>
              <td>${item.noCount}</td>
              <td>${escapeHtml(statusText(item.investigationStatus))}</td>
              <td class="trash-cell">${trashButton(`data-desk-delete-case="${item.id}" data-desk-file="${escapeHtml(item.fileName || "")}"`)}</td>
            </tr>`).join("")}
        </tbody>
      </table>
    </div>
    <p id="desk-date-status" class="hint"></p>`, true);
}

function renderInvestigationList(lines, fromExcel) {
  deskVisibleLines = lines;
  const byDevice = new Map();
  investigationGroups(lines).forEach((group) => {
    const id = group[0].serviceAccountId || "—";
    const history = byDevice.get(id) || [];
    history.push(group);
    byDevice.set(id, history);
  });
  if (!byDevice.size) {
    return `<p class="hint">${fromExcel ? t("Αυτό το Excel δεν έχει συσκευές.") : `Καμία συσκευή ακόμη μέσα στο ${scopePlace()}.`}</p>${deskActionBar(fromExcel)}`;
  }
  const rows = [...byDevice.entries()].map(([id, days]) => {
    days.flat().forEach((line) => {
      if (line.logsDownloaded) {
        progressFor(id).logsDownloaded = true;
      }
    });
    const station = days.flat().find((line) => line.stationName)?.stationName;
    const terminal = days.flat().find((line) => line.terminalCode)?.terminalCode;
    const editing = days.some((group) => deskLineKey(group[0]) === deskEditKey);
    const dayBoxes = days.map((group) => {
      const line = group[0];
      const key = deskLineKey(line);
      return `
              <tr>
                <td><input type="checkbox" data-desk-pick="${escapeHtml(key)}" data-desk-device="${escapeHtml(id)}" ${deskPick.has(key) ? "checked" : ""}></td>
                <td>${escapeHtml(formatFileDay(lineDay(line)))}</td>
                ${deskOperator === "OASA" ? `<td>${escapeHtml(line.terminalCode || "")}</td><td>${escapeHtml(line.stationName || "")}</td>` : ""}
                <td>${escapeHtml(line.origin === "device" ? t("συσκευή") : (line.fileName || "excel"))}</td>
                <td>${group.length}</td>
                <td>${escapeHtml(line.conclusion || "—")}</td>
                <td class="row-actions">${deskDeviceAction(line)} <button type="button" data-desk-edit="${escapeHtml(key)}">${t("Επεξεργασία")}</button></td>
                <td class="trash-cell">${trashButton(`data-desk-delete-device="${escapeHtml(key)}"`)}</td>
              </tr>
              ${deskEditKey === key ? `<tr><td colspan="9">${renderDeskEdit(group)}</td></tr>` : ""}`;
    }).join("");
    return `
    <div class="desk-device">
      ${fromExcel ? `<label class="desk-device-mark"><input type="checkbox" data-desk-pick-device="${escapeHtml(id)}"></label>` : ""}
      <details${editing ? " open" : ""}>
        <summary class="mono">${escapeHtml(id)}${deviceIsComplete(id) ? ` · ${t("Ολοκληρώθηκε")}` : ""}${deskOperator === "OASA" ? ` · ${escapeHtml(station || "χωρίς σταθμό")}${terminal ? ` · τερματικό ${escapeHtml(terminal)}` : ""}` : ""} ${progressBoxes(id)}</summary>
        <div class="table-wrap desk-table">
          <table>
            <thead><tr><th></th><th>Ημερομηνία</th>${deskOperator === "OASA" ? "<th>Τερματικό</th><th>Σταθμός</th>" : ""}<th>Προέλευση</th><th>Συναλλαγές</th><th>Συμπέρασμα</th><th></th><th></th></tr></thead>
            <tbody>${dayBoxes}</tbody>
          </table>
        </div>
      </details>
    </div>`;
  }).join("");
  return `${rows}${deskActionBar(fromExcel)}`;
}

function cssAttr(value) {
  return String(value).replace(/\\/g, "\\\\").replace(/"/g, "\\\"");
}

function trashButton(attrs) {
  return `<button type="button" class="trash-btn" ${attrs} title="${t("Διαγραφή")}" aria-label="${t("Διαγραφή")}">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V5h6v2M7 7l1 12h8l1-12"/></svg>
  </button>`;
}

function deskActionBar(fromExcel) {
  const back = fromExcel
    ? `<button type="button" data-desk-close="1">${t("Πίσω")}</button>`
    : `<button type="button" class="desk-up" data-desk-up="1">${t("Πίσω")}</button>`;
  return `
    <p id="desk-pick-status" class="hint"></p>
    <div class="actions actions-back desk-foot">
      ${back}
      <button type="button" class="primary" data-desk-investigate="1">${t("Διερεύνηση επιλεγμένων")}</button>
    </div>`;
}

function syncDeviceMarks() {
  document.querySelectorAll("[data-desk-pick-device]").forEach((box) => {
    const id = box.dataset.deskPickDevice;
    const days = [...document.querySelectorAll(`input[data-desk-pick][data-desk-device="${cssAttr(id)}"]`)];
    const on = days.filter((item) => item.checked).length;
    box.checked = days.length > 0 && on === days.length;
    box.indeterminate = on > 0 && on < days.length;
  });
}

function deskLineKey(line) {
  return `${line.caseId}\u001f${line.serviceAccountId || ""}\u001f${lineDay(line)}`;
}

function linesForDeskKey(key) {
  return deskVisibleLines.filter((line) => deskLineKey(line) === key);
}

function clockPart(value) {
  const match = String(value || "").match(/T(\d{2}):(\d{2})/);
  if (!match || (match[1] === "00" && match[2] === "00")) {
    return "";
  }
  return `${match[1]}:${match[2]}`;
}

function renderDeskEdit(group) {
  const line = group[0];
  const key = deskLineKey(line);
  const oasa = deskOperator === "OASA";
  return `
    <form class="catalog-form" data-desk-edit-form="${escapeHtml(key)}" onsubmit="return saveDeskDeviceEdit(event)">
      <label>CTVM <input name="serviceAccountId" value="${escapeHtml(line.serviceAccountId || "")}" required></label>
      ${oasa ? `
        <label>${t("Τερματικό")} <input name="terminalCode" value="${escapeHtml(line.terminalCode || "")}"></label>
        <label>${t("Σταθμός")} <input name="stationName" value="${escapeHtml(line.stationName || "")}"></label>
      ` : ""}
      ${group.map((item) => `
        <label>${t("Ημερομηνία")} <input class="day-input" name="day-${item.id}" value="${escapeHtml(item.transactionDate || item.fileDate ? formatFileDay(lineDay(item)) : "")}" placeholder="dd/mm/yyyy"></label>
        <label>${t("Ώρα")} <input name="clock-${item.id}" value="${escapeHtml(clockPart(item.transactionDate))}" placeholder="08:23"></label>
        <label>Transaction ID <input name="transaction-${item.id}" value="${escapeHtml(item.transactionId || "")}"></label>
        <label>${t("Ποσό")} <input name="amount-${item.id}" inputmode="decimal" value="${item.amount ?? ""}"></label>
        <label>${t("Κωδικός")} <input name="code-${item.id}" value="${escapeHtml(item.resultCode || "")}"></label>
        <label>${t("Απόφαση")}
          <select name="decision-${item.id}">
            <option value="" ${item.decision ? "" : "selected"}>${t("Εκκρεμεί")}</option>
            <option value="YES" ${item.decision === "YES" ? "selected" : ""}>YES</option>
            <option value="NO" ${item.decision === "NO" ? "selected" : ""}>NO</option>
          </select>
        </label>
      `).join("")}
      <button type="submit">${t("Αποθήκευση")}</button>
      <p class="hint" data-edit-status></p>
    </form>`;
}

function lineStamp(day, clock) {
  if (!day) {
    return null;
  }
  const time = /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(clock || "") ? clock : "00:00";
  return `${day}T${time}:00`;
}

async function saveDeskDeviceEdit(event) {
  event.preventDefault();
  const form = event.target;
  const key = form.dataset.deskEditForm;
  const group = linesForDeskKey(key);
  const status = form.querySelector("[data-edit-status]");
  const serviceAccountId = String(new FormData(form).get("serviceAccountId") || "").trim().toUpperCase();
  if (!/^CTVM\d{8}$/.test(serviceAccountId)) {
    if (status) {
      status.textContent = t("Το CTVM πρέπει να είναι CTVM και 8 ψηφία.");
    }
    return false;
  }
  const data = new FormData(form);
  const hasPlace = Boolean(form.querySelector("[name=terminalCode]"));
  const terminal = hasPlace ? String(data.get("terminalCode") || "").trim() : "";
  const station = hasPlace ? String(data.get("stationName") || "").trim() : "";
  for (const line of group) {
    const day = isoFromDisplay(data.get(`day-${line.id}`));
    const clock = String(data.get(`clock-${line.id}`) || "").trim();
    if (String(data.get(`day-${line.id}`) || "").trim() && !day) {
      if (status) {
        status.textContent = t("Γράψε την ημερομηνία ως dd/mm/yyyy.");
      }
      return false;
    }
    if (clock && !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(clock)) {
      if (status) {
        status.textContent = t("Η ώρα της συναλλαγής γράφεται 08:23.");
      }
      return false;
    }
    const amountText = String(data.get(`amount-${line.id}`) || "").trim().replace(",", ".");
    const amount = amountText === "" ? null : Number(amountText);
    if (amountText !== "" && Number.isNaN(amount)) {
      if (status) {
        status.textContent = t("Το ποσό δεν διαβάζεται.");
      }
      return false;
    }
    const result = await patchDeskLine(line.id, {
      hasServiceAccountId: true,
      serviceAccountId,
      ...(hasPlace ? { hasTerminalCode: true, terminalCode: terminal, hasStationName: true, stationName: station } : {}),
      hasTransactionDate: true,
      transactionDate: lineStamp(day, clock),
      hasTransactionId: true,
      transactionId: String(data.get(`transaction-${line.id}`) || "").trim(),
      hasAmount: true,
      amount,
      hasResultCode: true,
      resultCode: String(data.get(`code-${line.id}`) || "").trim(),
      hasDecision: true,
      decision: String(data.get(`decision-${line.id}`) || "")
    });
    if (result.error) {
      if (status) {
        status.textContent = result.error;
      }
      return false;
    }
  }
  deskEditKey = null;
  const renamed = serviceAccountId !== (group[0]?.serviceAccountId || "");
  if (renamed && deskPick.has(key)) {
    deskPick.delete(key);
  }
  renderDatabase();
  return false;
}

async function investigateDeskSelection() {
  const chosen = deskVisibleLines.filter((line) => deskPick.has(deskLineKey(line)));
  const note = document.querySelector("#desk-pick-status");
  if (!chosen.length) {
    if (note) {
      note.textContent = t("Τσέκαρε τις συσκευές που θα διερευνηθούν μαζί.");
    }
    return;
  }
  const accounts = [...new Set(chosen.map((line) => line.serviceAccountId).filter(Boolean))];
  activeCaseId = chosen[0].caseId;
  activeCaseLines = chosen;
  fileName = chosen[0].fileName || accounts.join(", ");
  importProfile = deskOperator === "OASA" ? "OASA" : "OSETH";
  entryOperator = deskOperator || "OSETH";
  entryNetwork = deskOperator === "OASA" ? deskNetwork : null;
  importedRows = chosen.map((line) => ({
    rowNumber: line.rowNumber,
    mobility: classifyMobility(line.serviceAccountId),
    disposition: line.decision === "YES" ? "AutomaticYes" : "NeedsIp",
    decision: line.decision === "YES" || line.decision === "NO" ? line.decision : null,
    screenReason: line.faultType || "Από το General.",
    operator: entryOperator,
    oasaTerminal: line.terminalCode || null,
    stationName: line.stationName || null,
    immediate: {
      serviceAccountId: line.serviceAccountId,
      amount: line.amount,
      eticketTransactionResult: line.resultCode,
      transactionId: line.transactionId,
      transactionDate: line.transactionDate,
      rrn: line.rrn || null
    }
  }));
  refreshDevices();
  batchMode = true;
  batchSelection = new Set(accounts);
  deviceWorkflowActive = false;
  selectedServiceAccountId = null;
  selectedInvestigationDeviceId = null;
  const progressResult = await deskFetch(`/api/desk/progress?${deskQuery()}`);
  if (Array.isArray(progressResult.payload)) {
    progressResult.payload.forEach(applyStoredProgress);
  }
  currentView = "flow";
  reachedIps = false;
  reachedLogs = false;
  reachedDiagnosis = false;
  reportReady = false;
  await goToStep(2);
}

async function deleteDeskDevice(key) {
  const group = linesForDeskKey(key);
  const name = group[0]?.serviceAccountId || "";
  if (!group.length || !window.confirm(`${t("Να διαγραφεί η συσκευή")} ${name};`)) {
    return;
  }
  const result = await deskFetch("/api/desk/lines/delete", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(deskScopeBody({ ids: group.map((line) => line.id) }))
  });
  if (result.error) {
    const note = document.querySelector("#desk-pick-status");
    if (note) {
      note.textContent = result.error;
    }
    return;
  }
  deskPick.delete(key);
  if (deskEditKey === key) {
    deskEditKey = null;
  }
  renderDatabase();
}

async function deleteDeskCase(id, name) {
  if (!window.confirm(`${t("Να διαγραφεί το αρχείο")} ${name || ""}`.trim() + ";")) {
    return;
  }
  const result = await deskFetch(`/api/desk/cases/${id}?${deskQuery()}`, { method: "DELETE" });
  if (result.error) {
    return;
  }
  if (deskCaseFocus === id) {
    deskCaseFocus = null;
  }
  deskPick = new Set([...deskPick].filter((key) => !key.startsWith(`${id}\u001f`)));
  renderDatabase();
}

async function deleteLegacyBatch(id, name) {
  if (!window.confirm(`${t("Να διαγραφεί το αρχείο")} ${name || ""}`.trim() + ";")) {
    return;
  }
  const result = await deskFetch(`/api/imports/${id}`, { method: "DELETE" });
  if (!result.error) {
    renderDatabase();
  }
}

function deskDeviceAction(line) {
  const id = line.serviceAccountId || "";
  const day = lineDay(line);
  const attrs = `data-desk-device="${escapeHtml(id)}" data-desk-day="${escapeHtml(day)}"`;
  if (deviceIsComplete(id)) {
    return `<span class="device-done">${t("Ολοκληρώθηκε")}</span> <button type="button" data-desk-view="${line.caseId}" ${attrs}>${t("Αποτελέσματα")}</button>`;
  }
  return `<button type="button" data-desk-continue="${line.caseId}" ${attrs}>${t("Συνέχεια")}</button>`;
}

function deskCloseButton() {
  return `<div class="actions actions-back"><button type="button" data-desk-close="1">${t("Πίσω")}</button></div>`;
}

function renderDeskResult(lines) {
  const line = lines[0];
  if (!line) {
    return `<p class="hint">${t("Δεν βρέθηκαν αποτελέσματα.")}</p>${deskCloseButton()}`;
  }
  const id = line.serviceAccountId || "";
  const progress = viewProgress(id);
  return `
    <p class="scope-current">${escapeHtml(id)} · ${escapeHtml(formatFileDay(lineDay(line)))} · ${t("Ολοκληρώθηκε")}</p>
    ${progressBoxes(id)}
    <p class="hint">${t("Τύπος σφάλματος")}: ${escapeHtml(errorKindLabel(progress.errorKind) || "—")}${progress.errorNote ? ` · ${escapeHtml(progress.errorNote)}` : ""}</p>
    <p class="hint">${t("Συμπέρασμα")}: ${escapeHtml(line.conclusion || "—")} · ${escapeHtml(line.fileName || t("συσκευή"))}</p>
    ${deskCloseButton()}
  `;
}

function renderLegacyFiles(batches) {
  const dated = (Array.isArray(batches) ? batches : []).map((batch) => ({ ...batch, day: formatFileDay(batch.fileDate) }));
  if (!dated.length) {
    return "";
  }
  return deskFold("Παλιότερα", `
    <p class="hint">${t("Αρχεία που είχαν ήδη γραφτεί πριν τα χωριστά ράφια.")}</p>
    <div class="table-wrap desk-table">
      <table>
        <thead>
          <tr><th>Ημερομηνία</th><th>Όνομα αρχείου</th><th>YES</th><th>NO</th><th>Εκκρεμεί</th><th></th></tr>
        </thead>
        <tbody>
          ${dated.map((file) => `
            <tr>
              <td>${escapeHtml(file.day)}</td>
              <td>${escapeHtml(file.title || file.fileName || "")}</td>
              <td>${file.yesCount}</td>
              <td>${file.noCount}</td>
              <td>${file.pendingCount}</td>
              <td>
                <button type="button" data-resume-batch="${escapeHtml(file.batchId)}">${t("Άνοιγμα")}</button>
                <button type="button" data-delete-batch="${escapeHtml(file.batchId)}" data-desk-file="${escapeHtml(file.title || file.fileName || "")}">${t("Διαγραφή")}</button>
              </td>
            </tr>`).join("")}
        </tbody>
      </table>
    </div>`, false);
}

function statusText(value) {
  if (value === "logs") return t("έχουν κατέβει logs");
  if (value === "concluded") return t("συμπέρασμα");
  return t("ανοιχτή");
}

function formatFileDay(value) {
  if (!value) {
    return "Χωρίς ημερομηνία";
  }
  const [year, month, day] = String(value).slice(0, 10).split("-");
  if (!year || !month || !day) {
    return String(value);
  }
  return `${day}/${month}/${year}`;
}

function isoFromDisplay(value) {
  const match = String(value || "").trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) {
    return null;
  }
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null;
  }
  return `${match[3]}-${match[2]}-${match[1]}`;
}

function dayField(attr, value) {
  const shown = value ? formatFileDay(value) : "";
  const text = shown === "Χωρίς ημερομηνία" ? "" : shown;
  return `<input class="day-input" inputmode="numeric" placeholder="dd/mm/yyyy" ${attr} value="${escapeHtml(text)}">`;
}

function lineDay(line) {
  const transaction = line?.transactionDate ? String(line.transactionDate).slice(0, 10) : "";
  const file = line?.fileDate ? String(line.fileDate).slice(0, 10) : "";
  return transaction || file;
}

function uniqueExcelCases(cases) {
  const byName = new Map();
  cases.forEach((item) => {
    const key = String(item.fileName || item.id || "").trim().toLowerCase();
    const current = byName.get(key);
    if (!current || String(item.importedAt || "") > String(current.importedAt || "")) {
      byName.set(key, item);
    }
  });
  return [...byName.values()];
}

function investigationGroups(lines) {
  const groups = new Map();
  lines.forEach((line) => {
    const key = `${line.serviceAccountId || ""}|${lineDay(line)}`;
    const group = groups.get(key) || [];
    group.push(line);
    groups.set(key, group);
  });
  return [...groups.values()];
}

function statusLabel(decision) {
  if (decision === "YES") return "YES";
  if (decision === "NO") return "NO";
  return "Εκκρεμεί";
}

async function resumeBatch(batchId) {
  const rows = await fetchJson(`/api/imports/${batchId}/rows`);
  const stored = Array.isArray(rows) ? rows : [];
  if (!stored.length) {
    return;
  }
  fileName = stored[0].fileName || "";
  importedRows = stored.map(storedToWorkingRow);
  currentView = "flow";
  reachedIps = true;
  reachedLogs = true;
  reachedDiagnosis = true;
  reportReady = true;
  lastFindings = [];
  refreshDevices();
  if (devices.length) {
    await goToStep(2);
    return;
  }
  currentStep = 5;
  renderApp();
}

function storedToWorkingRow(row) {
  const decided = row.decision === "YES" || row.decision === "NO";
  return {
    rowNumber: row.rowNumber,
    mobility: row.mobility,
    decision: decided ? row.decision : null,
    disposition: row.decision === "YES" ? "AutomaticYes" : decided ? "Unclassified" : "NeedsIp",
    screenReason: decided ? row.decision : "Εκκρεμεί.",
    immediate: {
      serviceAccountId: row.serviceAccountId,
      rrn: row.rrn,
      amount: row.amount,
      eticketTransactionResult: row.eticketTransactionResult,
      transactionId: row.transactionId,
      transactionDate: row.transactionDate
    }
  };
}

async function fetchJson(url) {
  try {
    const response = await fetch(url);
    if (!response.ok) {
      return [];
    }
    return await response.json();
  } catch {
    return [];
  }
}

function renderIps() {
  const intro = ipIntro();
  ipBody.innerHTML = `
    <h2>${intro.title}</h2>
    <p class="hint">${intro.hint}</p>
    <div class="device-list" id="ip-devices">
      ${renderDeviceRows()}
    </div>
    <pre id="ip-log" class="run-log"></pre>
    <div class="actions">
      <button type="button" id="ssh-ping" onclick="runPingForCurrentMode()" disabled>Ping</button>
      <button type="button" class="primary" id="to-logs" onclick="goToStep(3)" disabled>${t("Συνέχεια στα Logs")}</button>
    </div>
    <div class="actions actions-back">
      ${deviceWorkflowActive
          ? `<button type="button" onclick="returnToDeviceList()">${t("Πίσω στις συσκευές")}</button>`
          : `<button type="button" onclick="goToStep(1)">${t("Πίσω στο Excel")}</button>`}
    </div>
  `;
  refreshContinueToLogs();
  noteKnownProgress();
  resolveIpsFromFiles();
}

function ipIntro() {
  if (isOasaFlow()) {
    return {
      title: t("Συσκευές ΟΑΣΑ"),
      hint: t("Η IP, ο αριθμός τερματικού και ο σταθμός έρχονται από το Ips_Oasa.json ή από τη βάση. Αν λείπει η IP, γράψ’ την εδώ. Το ping και το κατέβασμα logs είναι τα ίδια με τον OSETH.")
    };
  }
  if (importProfile === "DEVICE") {
    return {
      title: t("Καταχωρημένη συσκευή"),
      hint: t("Η IP έρχεται από τη βάση ή από τα αρχεία. Αν λείπει, γράψ’ την εδώ. Μετά είναι ping και logs, όπως σε κάθε συσκευή.")
    };
  }
  return {
    title: t("Συσκευές τύπου 02"),
    hint: t("IP και όχημα από Ips_TVM360.json / Ips_Mobile.json. Αν λείπει κάτι, γράψε το — πηγαίνει στη βάση CTVM IPs ως χειροκίνητο.")
  };
}

function renderDeviceRows() {
  const oasa = isOasaFlow();
  return `
    <div class="device-row ip-row${oasa ? " oasa-row" : ""}" style="color:var(--muted); font-size:11px; letter-spacing:.04em; text-transform:uppercase;">
      <span>CTVM</span><span>${t("Τύπος")}</span><span>IP</span>${oasa ? `<span>${t("Τερματικό")}</span><span>${t("Σταθμός")}</span>` : `<span>${t("Όχημα")}</span>`}<span>Ping</span>
    </div>
    ${workingDevices().map((device) => `
      <div class="device-progress-line">${batchCheck(device)}${progressBoxes(device.serviceAccountId)}${deviceIsComplete(device.serviceAccountId) ? `<span class="done-label">${t("Ολοκληρώθηκε")}</span>` : ""}</div>
      <div class="device-row ip-row${oasa ? " oasa-row" : ""}">
        <span class="mono">${escapeHtml(device.serviceAccountId)}</span>
        <span>${mobilityLabel(device.mobility)}</span>
        <input class="ip-edit" data-id="${escapeHtml(device.serviceAccountId)}" value="${escapeHtml(device.ip || "")}" placeholder="π.χ. 10.249.19.21" onchange="saveDeviceMapping(this)">
        ${oasa ? `
          <input class="ip-edit terminal-edit" data-id="${escapeHtml(device.serviceAccountId)}" value="${escapeHtml(device.terminal || "")}" placeholder="αριθμός τερματικού" onchange="saveDeviceMapping(this)">
          <input class="ip-edit station-edit" data-id="${escapeHtml(device.serviceAccountId)}" value="${escapeHtml(device.station || "")}" placeholder="όνομα σταθμού" onchange="saveDeviceMapping(this)">
        ` : `
          <input class="ip-edit bus-edit" data-id="${escapeHtml(device.serviceAccountId)}" value="${escapeHtml(device.busNo || "")}" placeholder="π.χ. 2216" onchange="saveDeviceMapping(this)">
        `}
        <span class="${device.pingReachable === true ? "verdict-ok" : device.pingReachable === false ? "verdict-bad" : ""}">${escapeHtml(device.pingLabel || "")}</span>
      </div>
    `).join("")}
  `;
}

async function resolveIpsFromFiles() {
  const button = document.querySelector("#ip-lookup");
  if (button) {
    button.disabled = true;
  }
  setIpLog("Διάβασμα JSON + χειροκίνητων εγγραφών από τη βάση…");
  const response = await fetch("/api/devices/resolve", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      serviceAccountIds: devices.map((device) => device.serviceAccountId)
    })
  });
  const payload = await response.json().catch(() => ({}));
  if (button) {
    button.disabled = false;
  }
  if (!response.ok) {
    refreshPingButton();
    setIpLog(payload.message || "Δεν διαβάστηκαν τα αρχεία IP.");
    return;
  }
  for (const hit of payload.hits || []) {
    const device = devices.find((item) => item.serviceAccountId === hit.serviceAccountId);
    if (!device) {
      continue;
    }
    if (device.ip && (device.ipSource === "Ips_Oasa" || device.ipSource === "manual")) {
      markDeviceProgress(device.serviceAccountId, { ipMatched: true });
      continue;
    }
    device.ip = hit.ipAddress;
    device.busNo = hit.busNo || device.busNo;
    device.terminal = hit.terminal || device.terminal;
    device.station = hit.station || device.station;
    device.ipSource = hit.source;
    device.pingReachable = null;
    device.pingLabel = "";
    if (device.ip) {
      markDeviceProgress(device.serviceAccountId, { ipMatched: true });
    }
  }
  const list = document.querySelector("#ip-devices");
  if (list) {
    list.innerHTML = renderDeviceRows();
  }
  const missing = payload.missing || [];
  refreshPingButton();
  refreshContinueToLogs();
  setIpLog([
    `JSON κατάλογος: ${payload.catalogCount} συσκευές.`,
    `Βρέθηκαν (JSON ή χειροκίνητα): ${payload.matchedCount}.`,
    missing.length ? `Χωρίς IP — γράψε την χειροκίνητα: ${missing.join(", ")}` : "Όλες οι συσκευές του Excel έχουν IP."
  ].join("\n"));
}

function refreshPingButton() {
  const button = document.querySelector("#ssh-ping");
  if (button && !button.dataset.busy) {
    button.disabled = devicesWithIp().length === 0;
  }
}

function devicesWithIp() {
  return devices.filter((device) => String(device.ip || "").trim());
}

function runPingForCurrentMode() {
    if (deviceWorkflowActive) {
        const serviceAccountId = activeServiceAccountId();
        if (!serviceAccountId) {
            return;
        }
        pingDevices(serviceAccountId);
        return;
    }

    pingDevices();
}

async function pingDevices(serviceAccountId = null) {
    const target = serviceAccountId
        ? devicesWithIp().filter(
            (device) => device.serviceAccountId === serviceAccountId
        )
        : devicesWithIp();
  const button = document.querySelector("#ssh-ping");
  if (!target.length) {
    setIpLog("Πρώτα χρειάζεται IP για να σταλεί SSH ping.");
    refreshPingButton();
    return;
  }
  if (button) {
    button.disabled = true;
    button.dataset.busy = "1";
  }
  setIpLog("ping και μετά η IP κάθε συσκευής…");
  const response = await fetch("/api/logs/ping", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      devices: target.map((device) => ({
        serviceAccountId: device.serviceAccountId,
        ipAddress: String(device.ip).trim()
      }))
    })
  });
  const payload = await response.json().catch(() => ({}));
  if (button) {
    delete button.dataset.busy;
  }
  if (!response.ok) {
    refreshPingButton();
      setIpLog(payload.message || "Το SSH ping απέτυχε.");
      const continueButton = document.querySelector("#to-logs");
      if (continueButton) {
          continueButton.disabled = true;
      }
    return;
  }

  reachedIps = true;

  const results = Array.isArray(payload) ? payload : [];

  for (const result of results) {
    const device = devices.find((item) => item.serviceAccountId === result.serviceAccountId);
    if (!device) {
      continue;
    }
    device.pingReachable = result.reachable === true;
    device.pingLabel = (result.reachable ? "απάντησε · " : "αποτυχία · ") + (result.message || "");
    device.pingPort = result.port || null;
  }
  const list = document.querySelector("#ip-devices");
  if (list) {
    list.innerHTML = renderDeviceRows();
    }
    const continueButton = document.querySelector("#to-logs");

    if (continueButton) {
        const serviceAccountId = activeServiceAccountId();
        const sourceDevice = deviceWorkflowActive
            ? devices.find((item) => item.serviceAccountId === serviceAccountId)
            : null;

        const canContinue = deviceWorkflowActive
            ? (hasDeviceLog(sourceDevice) || readyToDownload(sourceDevice || {}))
            : workingDevices().some((device) => hasDeviceLog(device) || readyToDownload(device));

        continueButton.disabled = !canContinue;
    }
  refreshPingButton();
  const ok = results.filter((item) => item.reachable).length;
  setIpLog([
    `ping: ${ok} από ${results.length} απάντησαν οι ίδιες.`,
    ...results.map((item) => item.message)
  ].join("\n"));
}

function setIpLog(text) {
  const log = document.querySelector("#ip-log");
  if (log) {
    log.textContent = text;
    log.scrollTop = log.scrollHeight;
  }
}

function readyToDownload(device) {
  return Boolean(device?.ip) && device.pingReachable === true;
}

function refreshContinueToLogs() {
  const button = document.querySelector("#to-logs");
  if (!button) {
    return;
  }
  button.disabled = !workingDevices().some((device) => hasDeviceLog(device) || readyToDownload(device));
}

function noteKnownProgress() {
  for (const device of devices) {
    const current = progressFor(device.serviceAccountId);
    const patch = {};
    if (device.ip && !current.ipMatched) {
      patch.ipMatched = true;
    }
    if (Object.keys(patch).length) {
      markDeviceProgress(device.serviceAccountId, patch);
    }
  }
}

function renderDownload() {
    const visibleDevices = workingDevices();

    const already = visibleDevices.filter((device) => hasDeviceLog(device));
    const readyDevices = visibleDevices.filter((device) => !hasDeviceLog(device) && readyToDownload(device));
    const skippedDevices = visibleDevices.filter(
        (device) => !hasDeviceLog(device) && !readyToDownload(device)
    );
  const fixed = readyDevices.filter((device) => device.mobility === "Fixed");
  const mobile = readyDevices.filter((device) => device.mobility === "Mobile");
  const other = readyDevices.filter((device) => device.mobility !== "Fixed" && device.mobility !== "Mobile");
  const sections = [
    [t("Κινητά"), mobile, ""],
    [t("Σταθερά"), fixed, ""],
    [t("Άγνωστο"), other, ""],
    [t("Έχουν ήδη log"), already, ""],
    [t("Δεν κατεβαίνουν"), skippedDevices, t("Αποτυχία ping. Μπορείς να αφήσεις το αρχείο χειροκίνητα.")]
  ];

  dlBody.innerHTML = `
    <h2>Logs</h2>
    <div class="dl-overall" id="dl-overall">
      <span class="dl-overall-label">${t("Φόρτωση")}</span>
      <span class="dl-overall-track"><span class="dl-overall-fill" id="dl-overall-fill"></span></span>
      <span class="dl-overall-pct" id="dl-overall-pct">0%</span>
    </div>
    <p class="hint">Θα κατέβουν ${readyDevices.length} συσκευές με επιτυχές ping${already.length ? `. ${already.length} έχουν ήδη log και δεν χρειάζονται ping` : ""}${skippedDevices.length ? `. ${skippedDevices.length} χωρίς log και χωρίς επιτυχές ping δεν κατεβαίνουν` : ""}. Middleware: το nlog. Κινητό: κατεβαίνει το zip και γίνεται extract. Άλλο service: journalctl στο home και κατέβασμα από εκεί. Φάκελος: Desktop\\Amco files\\logs\\OSETH.</p>
    ${sections.filter(([, list]) => list.length).map(([title, list, note]) => `
      <h3>${title}</h3>
      ${note ? `<p class="hint">${note}</p>` : ""}
      ${deviceMiniList(list)}
    `).join("")}
    <pre id="dl-log" class="run-log"></pre>
    <div class="actions">
      <button type="button" class="primary" id="start-download" onclick="startLogDownload()" ${readyDevices.length ? "" : "disabled"}>${t("Κατέβασμα με scp")}</button>
      <button type="button" class="primary" id="to-diagnosis" onclick="goToStep(4)" ${logsOnHand() ? "" : "disabled"}>${t("Συνέχεια στη διάγνωση")}</button>
    </div>
    <div class="actions actions-back">
      ${deviceWorkflowActive
          ? `<button type="button" onclick="returnToDeviceList()">${t("Πίσω στις συσκευές")}</button>`
          : `<button type="button" id="back-tb" onclick="goToStep(2)">${t("Πίσω στις IPs")}</button>`}
    </div>
  `;
  paintDownloadBars();
}

function deviceMiniList(list) {
  if (!list.length) {
    return "";
  }
  return `<div class="device-list">${list.map((device) => `
    <div class="device-row dl-row">
      ${progressBoxes(device.serviceAccountId, logPercentFor(device))}
      <span class="mono dl-id">${escapeHtml(device.serviceAccountId)}</span>
      <span class="dl-meta">${mobilityLabel(device.mobility)}${device.mobility === "Mobile" ? " · zip" : ""} · ${escapeHtml(serviceLabel(device.logService))} · ${(device.logDates || []).join(", ") || "χωρίς ημερομηνία"}${device.clockTime ? " · " + escapeHtml(device.clockTime) : ""} · ${escapeHtml(pingDownloadLabel(device))}</span>
      <input class="ip-edit" data-id="${escapeHtml(device.serviceAccountId)}" value="${escapeHtml(device.ip || "")}" placeholder="IP" onchange="saveDeviceMapping(this)">
      <label class="log-drop">Drop
        <input type="file" accept=".log,.zip,.txt" data-id="${escapeHtml(device.serviceAccountId)}" onchange="uploadManualLog(this)">
      </label>
      <span class="mono dl-status">${escapeHtml(device.downloadStatus || "—")}</span>
    </div>
  `).join("")}</div>`;
}

let dlClock = { id: null, started: 0 };

function logPercentFor(deviceOrId) {
  const id = typeof deviceOrId === "string" ? deviceOrId : deviceOrId?.serviceAccountId;
  const device = typeof deviceOrId === "string"
    ? devices.find((item) => item.serviceAccountId === id)
    : deviceOrId;
  if (!id) {
    return 0;
  }
  if (device && hasDeviceLog(device)) {
    return 100;
  }
  const status = window.__dlStatus;
  const result = (status?.results || []).find((item) => item.serviceAccountId === id);
  if (result) {
    if (result.status === "downloaded" || result.status === "empty" || result.localPath) {
      return 100;
    }
    return 0;
  }
  if (status?.running && status.activeServiceAccountId === id && typeof status.activePercent === "number") {
    return status.activePercent;
  }
  const phase = status?.phase || "";
  if (status?.running && (phase === id || phase.startsWith(id + " "))) {
    if (dlClock.id !== id) {
      dlClock = { id, started: performance.now() };
    }
    const elapsed = (performance.now() - dlClock.started) / 1000;
    return Math.min(92, Math.round(92 * (1 - Math.exp(-elapsed / 28))));
  }
  return 0;
}

function paintDownloadBars() {
  const meter = workingDevices().filter((device) => hasDeviceLog(device) || readyToDownload(device));
  const overall = meter.length
    ? Math.round(meter.reduce((sum, device) => sum + logPercentFor(device), 0) / meter.length)
    : 0;
  const fill = document.querySelector("#dl-overall-fill");
  const pct = document.querySelector("#dl-overall-pct");
  if (fill) {
    fill.style.width = overall + "%";
  }
  if (pct) {
    pct.textContent = overall + "%";
  }
  document.querySelectorAll("[data-log-fill]").forEach((box) => {
    const value = logPercentFor(box.dataset.logFill);
    const done = value >= 100;
    box.classList.toggle("logs-fill", !done);
    box.classList.toggle("logs-done", done);
    box.classList.toggle("on", false);
    if (done) {
      box.style.removeProperty("--fill");
    } else {
      box.style.setProperty("--fill", value + "%");
    }
  });
}

async function saveDeviceMapping(input) {
  const id = input.dataset.id;
  const device = devices.find((item) => item.serviceAccountId === id);
  if (!device) {
    return;
  }
  const row = input.closest(".device-row");
  const ip = (row?.querySelector(".ip-edit:not(.bus-edit):not(.terminal-edit):not(.station-edit)")?.value || device.ip || "").trim();
  const bus = (row?.querySelector(".bus-edit")?.value || device.busNo || "").trim();
  const terminal = (row?.querySelector(".terminal-edit")?.value || device.terminal || "").trim();
  const station = (row?.querySelector(".station-edit")?.value || device.station || "").trim();
  device.ip = ip || null;
  device.busNo = bus || null;
  device.terminal = terminal || null;
  device.station = station || null;
  importedRows.forEach((row) => {
    if (sameAccount(row.immediate?.serviceAccountId, device.serviceAccountId)) {
      row.stationName = station || null;
      if (terminal) {
        row.oasaTerminal = terminal;
      }
    }
  });
  device.pingReachable = null;
  device.pingLabel = "";
  refreshPingButton();
  const status = row?.querySelector("span:last-child");
  if (status) {
    status.textContent = "";
    status.className = "";
  }
  if (!ip) {
    return;
  }
  const response = await fetch("/api/devices/ip", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      serviceAccountId: device.serviceAccountId,
      ipAddress: ip,
      busNo: bus,
      mobility: device.mobility
    })
  });
  const network = importProfile === "DEVICE" ? entryNetwork : deskNetwork;
  if (isOasaFlow() && ip && network) {
    await deskFetch("/api/desk/ips", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        operator: "OASA",
        network: network,
        serviceAccountId: device.serviceAccountId,
        ipAddress: ip,
        terminalCode: terminal,
        stationName: station,
        mobility: device.mobility,
        source: "manual"
      })
    });
  }
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    setIpLog(payload.message || "Invalid IP.");
    setDlLog(payload.message || "Invalid IP.");
  } else {
    device.ipSource = "manual";
  }
  markDeviceProgress(device.serviceAccountId, { ipMatched: true });
}

function pingDownloadLabel(device) {
  if (device.pingReachable === true) {
    return "ping ok";
  }
  if (device.pingReachable === false) {
    return "ping αποτυχία";
  }
  return "χωρίς ping";
}

async function startLogDownload() {
    const target = workingDevices().filter((device) => readyToDownload(device) && !hasDeviceLog(device));
  for (const device of devices) {
    if (target.includes(device)) {
      continue;
    }
    device.downloadStatus = device.pingReachable === false
      ? "ping αποτυχία — δεν κατεβαίνει"
      : "χωρίς επιτυχές ping — δεν κατεβαίνει";
  }
  if (!target.length) {
    renderDownload();
    setDlLog("Το κατέβασμα γίνεται μόνο για συσκευές που απάντησαν στο ping.");
    return;
  }
  const button = document.querySelector("#start-download");
  if (button) {
    button.disabled = true;
  }
  document.querySelectorAll(".dl-row").forEach((row) => {
    const id = row.querySelector(".ip-edit")?.dataset.id;
    const device = devices.find((item) => item.serviceAccountId === id);
    const cell = row.querySelector(".dl-status");
    if (device && cell) {
      cell.textContent = device.downloadStatus || "—";
    }
  });
  const fixedCount = target.filter((device) => device.mobility === "Fixed").length;
  const mobileCount = target.filter((device) => device.mobility === "Mobile").length;
  setDlLog(`Κατέβασμα ${target.length} συσκευών με επιτυχές ping: ${fixedCount} σταθερές, ${mobileCount} κινητές.`);
  const response = await fetch("/api/logs/download", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      devices: target.map((device) => ({
        serviceAccountId: device.serviceAccountId,
        mobility: device.mobility,
        ipAddress: device.ip,
        pingReachable: true,
        logDates: device.logDates || [],
        logService: device.logService || "middleware",
        clockTime: device.searchMode === "transaction" ? device.clockTime || null : null,
        grepPattern: device.searchMode === "range" ? device.grepText || null : null
      }))
    })
  });
  if (!response.ok && response.status !== 202) {
    const payload = await response.json().catch(() => ({}));
    setDlLog(payload.message || "Could not start download.");
    if (button) {
      button.disabled = false;
    }
    return;
  }
  pollLogDownload();
}

function pollLogDownload() {
  if (window.__dlTimer) {
    clearInterval(window.__dlTimer);
  }
  if (window.__dlPaint) {
    clearInterval(window.__dlPaint);
  }
  const tick = async () => {
    try {
      const response = await fetch("/api/logs/status");
      if (!response.ok) {
        return;
      }
      const status = await response.json();
      window.__dlStatus = status;
      applyDownloadStatus(status);
      if (!status.running) {
        clearInterval(window.__dlTimer);
        clearInterval(window.__dlPaint);
        const button = document.querySelector("#start-download");
        if (button) {
          button.disabled = false;
        }
      }
    } catch {
      // Keep polling.
    }
  };
  tick();
  window.__dlTimer = setInterval(tick, 400);
  window.__dlPaint = setInterval(() => {
    if (currentStep === 3) {
      paintDownloadBars();
    }
  }, 200);
}

function applyDownloadStatus(status) {
  for (const result of status.results || []) {
    const device = devices.find((item) => item.serviceAccountId === result.serviceAccountId);
    if (!device) {
      continue;
    }
      device.downloadStatus = result.message || result.status;

      if (result.localPath) {
          const pathChanged = device.localPath !== result.localPath;
          device.localPath = result.localPath;
          if (!progressFor(device.serviceAccountId).logsDownloaded) {
            markDeviceProgress(device.serviceAccountId, { logsDownloaded: true });
            noteDeskLogs(device.serviceAccountId);
          }
          if (!device.slicesCaptured || pathChanged) {
            device.slicesCaptured = true;
            captureDeviceSlices(device);
          }
      }

      const investigationDevice = investigationDevices.find(
          (item) => item.serviceAccountId === result.serviceAccountId
      );

      if (investigationDevice && ["downloaded", "error"].includes(result.status)) {
          const nextStep = result.status === "downloaded" ? "finding" : "logs";
          const signature = result.status + "|" + nextStep;
          investigationDevice.logsStatus = result.status;
          investigationDevice.currentStep = nextStep;
          if (investigationDevice.logsSaved !== signature) {
            investigationDevice.logsSaved = signature;
            fetch(`/api/devices/investigation/${investigationDevice.id}`, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(investigationDevice)
            }).catch((error) => {
                console.error("Αποτυχία αποθήκευσης κατάστασης Logs:", error);
            });
          }
      }
  }
  document.querySelectorAll(".dl-row").forEach((row) => {
    const id = row.querySelector(".ip-edit")?.dataset.id;
    const device = devices.find((item) => item.serviceAccountId === id);
    const cell = row.querySelector(".dl-status");
    if (device && cell) {
      cell.textContent = device.downloadStatus || "—";
    }
  });
  setDlLog((status.log || []).join("\n"));
  paintDownloadBars();
  const cases = document.querySelector("#step-download #log-cases");
  if (cases && !status.running) {
    cases.innerHTML = renderLogCases();
  }
  if (!status.running) {
    renderPipeline();
    const next = document.querySelector("#to-diagnosis");
    if (next) {
      next.disabled = !logsOnHand();
    }
  }
}

function setDlLog(text) {
  const log = document.querySelector("#dl-log");
  if (log) {
    log.textContent = text;
    log.scrollTop = log.scrollHeight;
  }
}

async function uploadManualLog(input) {
  const file = input.files?.[0];
  const id = input.dataset.id;
  if (!file || !id) {
    return;
  }
  const body = new FormData();
  body.append("file", file);
  body.append("serviceAccountId", id);
  setDlLog("Αποθήκευση " + file.name + " για " + id + "…");
  const response = await fetch("/api/logs/upload", { method: "POST", body });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    setDlLog(payload.message || "Το αρχείο δεν ανέβηκε.");
    return;
  }
  const device = devices.find((item) => item.serviceAccountId === id);
  if (device) {
    device.localPath = payload.localPath;
    device.downloadStatus = "χειροκίνητα · " + payload.fileName;
    device.slicesCaptured = true;
    captureDeviceSlices(device);
  }
  renderDownload();
  setDlLog("Το " + payload.fileName + " μπήκε χειροκίνητα για " + id + ".");
  renderPipeline();
}

function sameAccount(left, right) {
  const a = String(left || "").trim().toUpperCase();
  const b = String(right || "").trim().toUpperCase();
  return a.length > 0 && a === b;
}

function renderLogCases() {
  const ready = devices.filter((device) => device.localPath);
  if (!ready.length) {
    return `<p class="hint">Οι συναλλαγές ανοίγουν αφού κατέβει ή φορτωθεί το log.</p>`;
  }

  const buttons = [];
  for (const device of ready) {
    const rows = needsIpRows().filter((row) => sameAccount(row.immediate.serviceAccountId, device.serviceAccountId));
    if (!rows.length) {
      continue;
    }
    for (const row of rows) {
      const id = row.immediate.transactionId || "";
      const clock = clockForRow(row);
      const whole = row.searchMode === "range" || (row.logService && row.logService !== "middleware");
      const label = row.searchMode === "range"
        ? `${row.rangeFrom} – ${row.rangeUntil}`
        : (whole ? serviceLabel(row.logService) : (clock || id || "χωρίς ώρα"));
      buttons.push(`
        <button type="button" class="case-open" data-tx="${escapeHtml(id)}" data-clock="${escapeHtml(clock || "")}" data-whole="${whole ? "1" : ""}" data-device="${escapeHtml(device.serviceAccountId)}" onclick="openLogSlice(this)" ${whole || clock || id ? "" : "disabled"}>
          <span class="mono">${escapeHtml(device.serviceAccountId)}</span>
          <span class="mono">${escapeHtml(label)}</span>
          <span>${escapeHtml(formatDate(row.immediate.transactionDate))}</span>
        </button>`);
    }
  }

  if (!buttons.length) {
    return `<p class="hint">Δεν υπάρχει εκκρεμής συναλλαγή για τα logs που φορτώθηκαν.</p>`;
  }
  return `<div class="case-list">${buttons.join("")}</div>`;
}

function serviceLabel(service) {
  if (!service || service === "middleware") {
    return "middleware.service";
  }
  return service;
}

function clockFromOsethId(id) {
  const digits = String(id || "").replace(/\D/g, "");
  if (digits.length < 9) {
    return null;
  }
  const hh = digits.slice(4, 6);
  const mm = digits.slice(6, 8);
  const hour = Number(hh);
  const minute = Number(mm);
  if (hour > 23 || minute > 59) {
    return null;
  }
  return `${hh}:${mm}`;
}

function clockFromDate(value) {
  const raw = String(value || "").trim();
  const compact = raw.match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})/);
  if (compact) {
    return validClock(compact[4], compact[5]);
  }
  const marked = raw.match(/(?:T|\s)(\d{2}):(\d{2})/);
  if (marked) {
    return validClock(marked[1], marked[2]);
  }
  return null;
}

function validClock(hourText, minuteText) {
  const hour = Number(hourText);
  const minute = Number(minuteText);
  if (hour > 23 || minute > 59) {
    return null;
  }
  return `${hourText}:${minuteText}`;
}

function clockForRow(row) {
  if (row.clockTime) {
    return row.clockTime;
  }
  if (row.logService && row.logService !== "middleware") {
    return null;
  }
  if (importProfile === "OASA") {
    return clockFromDate(row.immediate?.transactionDate);
  }
  if (importProfile === "DEVICE") {
    return null;
  }
  return clockFromOsethId(row.immediate?.transactionId);
}

function daysBetween(from, until) {
  const days = [];
  const start = new Date(`${from}T00:00:00`);
  const end = new Date(`${until}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
    return days;
  }
  for (let cursor = new Date(start); cursor <= end && days.length < 32; cursor.setDate(cursor.getDate() + 1)) {
    const month = String(cursor.getMonth() + 1).padStart(2, "0");
    const day = String(cursor.getDate()).padStart(2, "0");
    days.push(`${cursor.getFullYear()}-${month}-${day}`);
  }
  return days;
}

function flowProfile(row) {
  if (row?.operator === "OASA" || row?.operator === "OSETH") {
    return row.operator;
  }
  if (importProfile === "OASA" || importProfile === "OSETH") {
    return importProfile;
  }
  if (entryOperator === "OASA" || entryOperator === "OSETH") {
    return entryOperator;
  }
  if (deskOperator === "OASA" || deskOperator === "OSETH") {
    return deskOperator;
  }
  return "OSETH";
}

function renderFlow(flow) {
  if (!flow) {
    return "";
  }
  const missing = (flow.deviations || []).map((item) =>
    `<li>Βήμα ${escapeHtml(item.stepNumber)}: ${escapeHtml(item.expected || "")}</li>`).join("");
  return `
    <section class="flow-reading">
      <h3>Αρχέτυπο flow</h3>
      <p class="hint">${escapeHtml(flow.flowMessage || "")}</p>
      ${missing ? `<ul>${missing}</ul>` : ""}
      <h3>Ερμηνεία</h3>
      <p class="${flow.errorKind ? "slice-miss" : "hint"}">${escapeHtml(flow.errorMessage || "")}</p>
    </section>`;
}

async function openLogSlice(button) {
  const transactionId = button.dataset.tx || "";
  const serviceAccountId = button.dataset.device || "";
  const clockTime = button.dataset.clock || "";
  const wholeFile = button.dataset.whole === "1";
  const panel = document.querySelector("#step-diagnosis:not([hidden]) #log-slice, #step-process:not([hidden]) #log-slice");
  if (!panel) {
    return;
  }
  document.querySelectorAll(".case-open").forEach((item) => item.classList.remove("selected"));
  button.classList.add("selected");
  const device = devices.find((item) => sameAccount(item.serviceAccountId, serviceAccountId) && item.localPath);
  const row = needsIpRows().find((item) =>
    sameAccount(item.immediate.serviceAccountId, serviceAccountId)
    && (wholeFile || String(item.immediate.transactionId || "") === transactionId));
  panel.hidden = false;
  if (!device) {
    panel.innerHTML = `<p class="slice-miss">Δεν υπάρχει log για αυτή τη συσκευή.</p>`;
    return;
  }
  const title = wholeFile ? serviceLabel(row?.logService) : (clockTime || transactionId);
  panel.innerHTML = `<p class="hint">Άνοιγμα ${escapeHtml(title)}…</p>`;
  const response = await fetch("/api/logs/slice", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      path: device.localPath,
      transactionId,
      rrn: row?.immediate?.rrn || null,
      transactionDate: row?.immediate.transactionDate || null,
      clockTime: clockTime || null,
      profile: flowProfile(row),
      wholeFile
    })
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.found) {
    panel.innerHTML = `
      <h3 class="mono">${escapeHtml(title)}</h3>
      <p class="slice-miss">${escapeHtml(payload.message || "Δε βρέθηκε η συναλλαγή.")}</p>`;
    return;
  }
  const lines = (payload.lines || []).map((line) => `
    <div class="slice-line ${escapeHtml(line.role || "between")}">
      <span class="slice-no">${escapeHtml(line.lineNumber)}</span>
      <span class="slice-text">${escapeHtml(line.text || "")}</span>
    </div>`).join("");
  panel.innerHTML = `
    <h3 class="mono">${escapeHtml(title)}</h3>
    <p class="hint">${escapeHtml(payload.logFileName || "")} · γραμμές ${escapeHtml(payload.lineStart)}–${escapeHtml(payload.lineEnd)}. ${escapeHtml(payload.message || "")}</p>
    ${payload.savedPath ? `<p class="hint">Η συναλλαγή αποθηκεύτηκε στο ${escapeHtml(payload.savedPath)}. Τα nlog μένουν στον ίδιο φάκελο.</p>` : ""}
    ${renderFlow(payload.flow)}
    <div class="slice-view">${lines}</div>`;
  panel.scrollIntoView({ block: "nearest" });
}

function renderDiagnosis() {
  const scopeIds = new Set(workingDevices().map((device) => device.serviceAccountId));
  const pending = needsIpRows().filter((row) => !scopeIds.size || scopeIds.has(row.immediate?.serviceAccountId));
  const logs = workingDevices().filter((device) => hasDeviceLog(device));
  if (!pending.length) {
    reportReady = logsStoredForPending();
    dxBody.innerHTML = `
      <h2>Error report</h2>
      <p class="hint">${t("Δεν υπάρχει γραμμή για διάγνωση. Τα αυτόματα YES και NO είναι στο πόρισμα.")}</p>
      <div class="actions">
        <button type="button" class="primary" onclick="goToStep(5)" ${canOpenFindings() ? "" : "disabled"}>${t("Πόρισμα")}</button>
      </div>
      <div class="actions actions-back">
        <button type="button" onclick="goToStep(3)">${t("Πίσω στα Logs")}</button>
      </div>`;
    renderPipeline();
    return;
  }
  const groups = deviceLogGroups(pending, logs);
  dxBody.innerHTML = `
    <h2>Error report</h2>
    <p class="hint">${t("Τα επιλεγμένα logs, από Selecting product μέχρι το επόμενο Selecting product.")}</p>
    <div id="device-logs">
      ${groups.length ? groups.map((group) => `
        <div class="device-log-row">
          ${batchCheck({ serviceAccountId: group.id })}
          <details class="device-log" data-device="${escapeHtml(group.id)}" ontoggle="loadDeviceLog(this)">
            <summary class="mono">${escapeHtml(group.id)} · ${group.rows.length} ${progressBoxes(group.id)}</summary>
            <div class="device-slice-host"><p class="hint">${t("Άνοιγμα των logs…")}</p></div>
          </details>
        </div>`).join("") : `<p class="hint">${t("Οι συναλλαγές ανοίγουν αφού κατέβει ή φορτωθεί το log.")}</p>`}
    </div>
    <p id="report-status" class="hint">${reportStatusText()}</p>
    <div class="actions">
      <button type="button" class="primary" id="run-report" onclick="runReporting()" ${logs.length ? "" : "disabled"}>${t("Reporting")}</button>
      <input id="other-note" placeholder="${t("ποιο είναι το σφάλμα")}" ${showManualChoice() ? "" : "hidden"}>
      <button type="button" id="other-manual" onclick="chooseManualReport()" ${showManualChoice() ? "" : "hidden"}>${t("Other")}</button>
      <button type="button" class="primary" id="to-findings" onclick="goToStep(5)" ${canOpenFindings() ? "" : "disabled"}>${t("Πόρισμα")}</button>
    </div>
    <div class="actions actions-back">
      <button type="button" onclick="goToStep(3)">${t("Πίσω στα Logs")}</button>
    </div>`;
  if (devicesReadyForFindings().length) {
    reportReady = true;
  }
  renderPipeline();
}

function deviceLogGroups(pending, logs) {
  const ready = new Set(logs.map((device) => device.serviceAccountId));
  return [...ready].sort().map((id) => ({
    id,
    rows: pending.filter((row) => sameAccount(row.immediate?.serviceAccountId, id))
  })).filter((group) => group.rows.length);
}

function devicesReadyForFindings() {
  return workingDevices().filter((device) => {
    const progress = progressFor(device.serviceAccountId);
    return progress.errorReported && progress.logsDownloaded;
  });
}

function showManualChoice() {
  const waiting = workingDevices().filter((device) => !progressFor(device.serviceAccountId).errorReported);
  if (!waiting.length || !reportChecked) {
    return false;
  }
  return waiting.some((device) => hasDeviceLog(device));
}

function reportStatusText() {
  if (reportManual) {
    return t("Other. Το σφάλμα καταχωρήθηκε και μπορείς να πας στο πόρισμα.");
  }
  if (reportChecked && devicesReadyForFindings().length) {
    return t("Το report βγήκε αυτόματα.");
  }
  if (reportChecked && deviceSlices.some((item) => item.found && item.deviated && !item.errorKind)) {
    return t("Αποκλίνει από το αρχέτυπο και δεν αντιστοιχεί σε κατηγορία. Πάτα Other.");
  }
  if (reportChecked) {
    return t("Δεν βγήκε αυτόματο report.");
  }
  return "";
}

function paintReportActions() {
  const status = document.querySelector("#report-status");
  const other = document.querySelector("#other-manual");
  const findings = document.querySelector("#to-findings");
  if (status) {
    status.textContent = reportStatusText();
  }
  const showOther = showManualChoice();
  if (other) {
    other.hidden = !showOther;
  }
  const note = document.querySelector("#other-note");
  if (note) {
    note.hidden = !showOther;
  }
  if (findings) {
    findings.disabled = !canOpenFindings();
  }
}

async function loadDeviceLog(details, force = false) {
  if ((!force && !details.open) || details.dataset.loaded === "1") {
    return;
  }
  details.dataset.loaded = "1";
  const host = details.querySelector(".device-slice-host");
  const id = details.dataset.device;
  const device = devices.find((item) => sameAccount(item.serviceAccountId, id));
  const rows = needsIpRows().filter((row) => sameAccount(row.immediate?.serviceAccountId, id));
  if (!host) {
    return;
  }
  if (!device?.localPath && !storedTransactionsHas(id)) {
    host.innerHTML = `<p class="slice-miss">${t("Δεν υπάρχει log για αυτή τη συσκευή.")}</p>`;
    return;
  }
  const blocks = [];
  for (const row of rows) {
    blocks.push(device?.localPath ? await fetchSliceBlock(device, row) : storedSliceFold(device || { serviceAccountId: id }, row));
  }
  host.innerHTML = blocks.join("") || `<p class="hint">${t("Δεν υπάρχει εκκρεμής συναλλαγή για τα logs που φορτώθηκαν.")}</p>`;
  refreshLogsFlag(id);
  paintReportActions();
  renderPipeline();
}

function storedTransactionsHas(id) {
  const prefix = String(id || "").trim().toUpperCase() + "|";
  for (const key of storedTransactions.keys()) {
    if (key.startsWith(prefix)) {
      return true;
    }
  }
  return false;
}

function transactionTitle(row) {
  const wholeFile = row.searchMode === "range" || (row.logService && row.logService !== "middleware");
  const clockTime = clockForRow(row) || "";
  const transactionId = row.immediate?.transactionId || "";
  return wholeFile ? serviceLabel(row.logService) : (clockTime || transactionId || t("χωρίς ώρα"));
}

function transactionFold(title, inner, lineCount) {
  return `
    <details class="tx-log">
      <summary class="mono">${escapeHtml(title)} · ${lineCount} ${t("γραμμές")}</summary>
      ${inner}
    </details>`;
}

function plainSliceHtml(text) {
  return String(text || "").split("\n").map((line, index) => `
    <div class="slice-line">
      <span class="slice-no">${index + 1}</span>
      <span class="slice-text">${escapeHtml(line)}</span>
    </div>`).join("");
}

function parseFlow(value) {
  if (!value) {
    return null;
  }
  if (typeof value === "object") {
    return value;
  }
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

function storedSliceFold(device, row) {
  const title = transactionTitle(row);
  const stored = storedTransactions.get(transactionStoreKey(device.serviceAccountId, transactionKey(row)));
  if (!stored) {
    return transactionFold(title, `<p class="slice-miss">${t("Δε βρέθηκε η συναλλαγή.")}</p>`, 0);
  }
  return transactionFold(title, `
    <p class="hint">${escapeHtml(stored.logFileName || "")}</p>
    ${renderFlow(parseFlow(stored.flowJson))}
    <div class="slice-view">${plainSliceHtml(stored.body)}</div>`, stored.lineCount || 0);
}

async function fetchAndStoreSlice(device, row) {
  const transactionId = row.immediate?.transactionId || "";
  const clockTime = clockForRow(row) || "";
  const wholeFile = row.searchMode === "range" || (row.logService && row.logService !== "middleware");
  const response = await fetch("/api/logs/slice", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      path: device.localPath,
      transactionId,
      rrn: row.immediate?.rrn || null,
      transactionDate: row.immediate?.transactionDate || null,
      clockTime: clockTime || null,
      profile: flowProfile(row),
      wholeFile
    })
  });
  const payload = await response.json().catch(() => ({}));
  const errorKind = payload.flow?.errorKind || "";
  const deviated = (payload.flow?.deviations || []).length > 0;
  deviceSlices = deviceSlices.filter((item) => !(sameAccount(item.id, device.serviceAccountId) && item.tx === transactionId));
  deviceSlices.push({ id: device.serviceAccountId, tx: transactionId, errorKind, found: Boolean(payload.found), deviated });
  if (response.ok && payload.found) {
    await storeTransactionLog(device, row, payload);
  }
  return payload;
}

async function fetchSliceBlock(device, row) {
  const title = transactionTitle(row);
  const payload = await fetchAndStoreSlice(device, row);
  if (!payload?.found) {
    return transactionFold(title, `<p class="slice-miss">${escapeHtml(payload?.message || t("Δε βρέθηκε η συναλλαγή."))}</p>`, 0);
  }
  const lines = (payload.lines || []).map((line) => `
    <div class="slice-line ${escapeHtml(line.role || "between")}">
      <span class="slice-no">${escapeHtml(line.lineNumber)}</span>
      <span class="slice-text">${escapeHtml(line.text || "")}</span>
    </div>`).join("");
  return transactionFold(title, `
    <p class="hint">${escapeHtml(payload.message || "")}</p>
    ${renderFlow(payload.flow)}
    <div class="slice-view">${lines}</div>`, (payload.lines || []).length);
}

async function runReporting() {
  const button = document.querySelector("#run-report");
  if (button) {
    button.disabled = true;
  }
  reportChecked = true;
  reportManual = false;
  const status = document.querySelector("#report-status");
  if (status) {
    status.textContent = t("Reporting…");
  }
  for (const details of document.querySelectorAll("#device-logs details.device-log")) {
    if (batchMode && !batchSelection.has(details.dataset.device)) {
      continue;
    }
    details.dataset.loaded = "";
    await loadDeviceLog(details, true);
  }
  await runProcess();
  for (const device of workingDevices()) {
    const slices = deviceSlices.filter((item) => sameAccount(item.id, device.serviceAccountId));
    const unmatched = slices.some((item) => item.found && item.deviated && !item.errorKind);
    const automatic = slices.some((item) => item.found && (item.errorKind || !item.deviated));
    if (!slices.length || unmatched || !automatic || progressFor(device.serviceAccountId).errorReported) {
      continue;
    }
    const kind = slices.find((item) => item.errorKind)?.errorKind || "";
    markDeviceProgress(device.serviceAccountId, kind
      ? { errorReported: true, errorKind: kind }
      : { errorReported: true });
  }
  reportReady = devicesReadyForFindings().length > 0;
  paintReportActions();
  renderPipeline();
}

function chooseManualReport() {
  const note = String(document.querySelector("#other-note")?.value || "").trim();
  const status = document.querySelector("#report-status");
  if (!note) {
    if (status) {
      status.textContent = t("Γράψε ποιο είναι το σφάλμα.");
    }
    return;
  }
  const targets = workingDevices().filter((device) => hasDeviceLog(device) && !progressFor(device.serviceAccountId).errorReported);
  if (!targets.length) {
    return;
  }
  targets.forEach((device) => markDeviceProgress(device.serviceAccountId, {
    errorReported: true,
    errorKind: "other",
    errorNote: note
  }));
  reportManual = true;
  reportReady = true;
  paintReportActions();
  renderPipeline();
}

function saveOtherError(event, id) {
  event.preventDefault();
  const note = String(new FormData(event.target).get("note") || "").trim();
  if (!note) {
    return false;
  }
  markDeviceProgress(id, { errorReported: true, errorKind: "other", errorNote: note });
  if (currentView === "flow" && currentStep === 5) {
    renderProcess();
  } else if (currentView === "errors") {
    renderErrorReports();
  } else if (currentView === "general") {
    renderExcelArchive();
  }
  return false;
}

function renderProcess() {
  const yes = decisionRows("YES");
  const no = decisionRows("NO");
  prBody.innerHTML = `
    <div class="categories verdict-counts">
      <div class="result-card yes">
        <div class="result-code">YES</div>
        <p class="result-meta">${countLabel(yes.length, "συναλλαγή", "συναλλαγές")}</p>
      </div>
      <div class="result-card no">
        <div class="result-code">NO</div>
        <p class="result-meta">${countLabel(no.length, "συναλλαγή", "συναλλαγές")}</p>
      </div>
    </div>
    <div class="verdict-grid">
      <section class="verdict-panel">
        <h2>YES</h2>
        <p class="hint">${yes.length ? "Τύπος 03 και τύπος 02 με ποσό 0,02." : "Καμία συναλλαγή YES."}</p>
        ${yes.length ? screenTable(yes, true) : ""}
      </section>
      <section class="verdict-panel">
        <h2>NO</h2>
        <p class="hint">${no.length ? "Συναλλαγές που κλείνουν ως NO." : "Καμία συναλλαγή NO."}</p>
        ${no.length ? screenTable(no, true) : ""}
      </section>
    </div>
    ${renderManualErrorForms()}
    <div class="actions actions-back">
      <button type="button" onclick="goToStep(4)">${t("Πίσω στη διάγνωση")}</button>
    </div>
  `;
}

function renderManualErrorForms() {
  const list = devices.filter((device) => {
    const progress = progressFor(device.serviceAccountId);
    const inScope = !findingsDeviceIds || findingsDeviceIds.has(device.serviceAccountId);
    return inScope && progress.findingsReady && !progress.errorReported;
  });
  if (!list.length) {
    return "";
  }
  return list.map((device) => `
    <form class="catalog-form" onsubmit="return saveOtherError(event, '${escapeHtml(device.serviceAccountId)}')">
      <p class="hint">${escapeHtml(device.serviceAccountId)} · ${t("Έχει πόρισμα και δεν έχει error report.")}</p>
      <label>${t("ποιο είναι το σφάλμα")} <input name="note" required></label>
      <button type="submit">${t("Other")}</button>
    </form>`).join("");
}

function decisionRows(decision) {
  return importedRows.filter((row) => row.decision === decision && (!findingsDeviceIds || findingsDeviceIds.has(row.immediate?.serviceAccountId)));
}

async function runProcess() {
  const button = document.querySelector("#run-process");
  const log = document.querySelector("#pr-log");
  if (button) {
    button.disabled = true;
  }
  if (log) {
    log.textContent = "Εντοπισμός συναλλαγών του Excel μέσα στα nlog…";
  }
  const response = await fetch("/api/logs/process", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      transactions: needsIpRows().filter((row) => workingDevices().some((device) => sameAccount(device.serviceAccountId, row.immediate?.serviceAccountId))).map((row) => ({
        transactionId: row.immediate.transactionId,
        rrn: row.immediate.rrn,
        amount: row.immediate.amount,
        transactionDate: row.immediate.transactionDate,
        serviceAccountId: row.immediate.serviceAccountId,
        mobility: row.mobility
      })),
      logs: workingDevices().filter((device) => device.localPath).map((device) => ({
        serviceAccountId: device.serviceAccountId,
        path: device.localPath
      }))
    })
  });
  const payload = await response.json().catch(() => ({}));
  if (button) {
    button.disabled = false;
  }
  if (!response.ok) {
    if (log) {
      log.textContent = payload.message || "Η επεξεργασία απέτυχε.";
    }
    return;
  }
  lastFindings = payload.findings || [];
  if (log) {
    log.textContent = [
      `Συναλλαγές Excel: ${payload.subjectCount}`,
      `Αρχεία log: ${payload.logFileCount}`,
      `Εντοπίστηκαν: ${payload.locatedCount}`,
      `Με ERROR: ${payload.errorSaleCount}`,
      `Δεν βρέθηκαν στο log: ${payload.notFoundCount}`,
      `Χωρίς log: ${payload.missingLogCount}`,
      payload.persisted ? "Αποθηκεύτηκαν στη MySQL (Error reports, CTVM IPs, General)." : (payload.persistMessage || "")
    ].filter(Boolean).join("\n");
  }
  const results = document.querySelector("#pr-results");
  if (results) {
    results.innerHTML = renderFindings(lastFindings);
  }
}

function refreshDevices() {
    const previous = new Map(
        devices.map((device) => [device.serviceAccountId, device])
    );

    const map = new Map();

    const rowsForDevices = importProfile === "OASA"
        ? importedRows.filter((row) =>
            ["NeedsIp", "AutomaticYes"].includes(row.disposition) &&
            row.immediate?.serviceAccountId
        )
        : needsIpRows();

    for (const row of rowsForDevices) {
        const id = row.immediate.serviceAccountId;

        if (!id) {
            continue;
        }

        const prior = previous.get(id);

        const current = map.get(id) || {
            serviceAccountId: id,
            mobility: row.mobility,
            transactions: 0,
            ip: prior?.ip || null,
            busNo: prior?.busNo || null,
            localPath: prior?.localPath || null,
            downloadStatus: prior?.downloadStatus || null,
            pingReachable: prior?.pingReachable ?? null,
            pingLabel: prior?.pingLabel || "",
            ipSource: prior?.ipSource || null,
            logDates: []
        };

        if (row.stationName) {
            current.station = row.stationName;
        }
        if (row.oasaTerminal) {
            current.terminal = row.oasaTerminal;
        }
        if (row.logService) {
            current.logService = row.logService;
        }
        if (row.clockTime) {
            current.clockTime = row.clockTime;
        }
        if (row.searchMode) {
            current.searchMode = row.searchMode;
        }
        if (row.grepText) {
            current.grepText = row.grepText;
        }
        if (row.rangeFrom && row.rangeUntil) {
            for (const day of daysBetween(row.rangeFrom, row.rangeUntil)) {
                if (!current.logDates.includes(day)) {
                    current.logDates.push(day);
                }
            }
        }
        if (row.resolvedIp) {
            current.ip = row.resolvedIp;
            current.ipSource = importProfile === "DEVICE" ? "manual" : "Ips_Oasa";
        }

        current.transactions++;

        const day = dayFromTransaction(row.immediate.transactionDate);

        if (day && !current.logDates.includes(day)) {
            current.logDates.push(day);
        }

        map.set(id, current);
    }

    devices = [...map.values()];

    for (const device of devices) {
        device.logDates.sort();
    }
}
function hasAnyLog() {
  return devices.some((device) => device.localPath);
}

async function mergeCachedIps() {
  try {
    const response = await fetch("/api/devices");
    if (!response.ok) {
      return;
    }
    const mappings = await response.json();
    const byDigits = new Map(mappings.map((item) => [digitsOf(item.serviceAccountId), item]));
    devices = devices.map((device) => {
      const cached = byDigits.get(digitsOf(device.serviceAccountId));
      if (!cached) {
        return device;
      }
      return {
        ...device,
        ip: cached.ipAddress || device.ip,
        busNo: cached.busNo || device.busNo,
        ipSource: cached.source || device.ipSource
      };
    });
  } catch {
    // Cache is optional until MySQL is connected.
  }
}

function resultCode(row) {
  const text = String(row.immediate?.eticketTransactionResult || "").trim();
  if (/^\d+$/.test(text)) {
    return text.padStart(2, "0");
  }
  return text;
}

function rowsByDisposition(name) {
  return importedRows.filter((row) => row.disposition === name);
}

function needsIpRows() {
  return rowsByDisposition("NeedsIp");
}

function countLabel(count, singular, plural) {
  return `${count} ${count === 1 ? t(singular) : t(plural)}`;
}

function mobilityLabel(value) {
  if (value === "Fixed") return t("Σταθερό");
  if (value === "Mobile") return t("Κινητό");
  return t("Άγνωστο");
}

function renderTable(headers, rows) {
  return `
    <div class="table-wrap">
      <table>
        <thead><tr>${headers.map((header) => `<th>${escapeHtml(header)}</th>`).join("")}</tr></thead>
        <tbody>
          ${rows.map((cells) => `
            <tr>${cells.map((cell, index) => `<td class="${index === 0 ? "mono" : ""}">${escapeHtml(String(cell))}</td>`).join("")}</tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `;
}

function dayFromTransaction(value) {
    if (!value) return null;

    const raw = String(value).trim();

    if (/^\d{14}$/.test(raw)) {
        return `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`;
    }

    return raw.slice(0, 10);
}

function formatDate(value) {
  if (!value) return "";
  const raw = String(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw.slice(0, 10)) && raw.length <= 10) {
    return formatFileDay(raw);
  }
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) {
    return formatFileDay(raw);
  }
  const stamp = `${String(date.getDate()).padStart(2, "0")}/${String(date.getMonth() + 1).padStart(2, "0")}/${date.getFullYear()}`;
  if (!/[T ]\d{2}:\d{2}/.test(raw)) {
    return stamp;
  }
  return `${stamp} ${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

function paintFileSummary() {
  if (!fileName || !importedRows.length) {
    return;
  }
  summary.hidden = false;
  const profileLabel = importProfile === "OASA" ? t("ΟΑΣΑ") : "OSETH";
  const detail = importProfile === "OASA"
    ? t("Το CTVM και η IP βγαίνουν από τον κωδικό τερματικού.")
    : t("Η απόφαση YES ή NO φαίνεται στο πόρισμα.");
  summary.innerHTML = `
    <h2>${escapeHtml(fileName)}</h2>
    <p>${profileLabel} · ${countLabel(importedRows.length, "γραμμή", "γραμμές")}. ${detail}</p>
  `;
}

function setStatus(text, isError = false) {
  setStatus.current = typeof text === "function" ? text : () => t(text);
  setStatus.error = isError;
  paintStatus();
}

function paintStatus() {
  if (!setStatus.current) {
    return;
  }
  statusLine.hidden = false;
  statusLine.textContent = setStatus.current();
  statusLine.classList.toggle("error", Boolean(setStatus.error));
}

function setDbStatus(kind, text) {
  dbStatus.className = "db-status " + kind;
  dbStatus.textContent = text;
}

function renderDbStatus(status) {
  const online = Boolean(status.connected);
  dbDot.textContent = online ? "online" : "offline";
  dbDot.classList.toggle("online", online);
  dbDot.classList.toggle("offline", !online);
  if (online) {
    setDbStatus("ok", `${t("Σε σύνδεση")} · ${status.database} @ ${status.host} · MySQL ${status.serverVersion}`);
  } else {
    setDbStatus("bad", t(status.message || "Offline."));
  }
}

async function loadStatus() {
  const response = await fetch("/api/database/status");
  renderDbStatus(await response.json());
}

function uniqueIds(values) {
  return [...new Set((values || []).filter(Boolean).map((id) => String(id).trim()).filter(Boolean))];
}

function digitsOf(value) {
  return String(value || "").replace(/\D/g, "");
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

document.querySelector(".lang-switch").addEventListener("click", (event) => {
  const button = event.target.closest("[data-lang]");
  if (!button) {
    return;
  }
  setLang(button.dataset.lang);
  refreshLanguage();
});

function applyChrome() {
  document.documentElement.lang = currentLang() === "en" ? "en" : "el";
  document.querySelectorAll("[data-i18n]").forEach((node) => {
    node.textContent = t(node.dataset.i18n);
  });
  document.querySelectorAll("[data-i18n-placeholder]").forEach((node) => {
    node.placeholder = t(node.dataset.i18nPlaceholder);
  });
  document.querySelectorAll(".lang-switch button").forEach((button) => {
    button.classList.toggle("active", button.dataset.lang === currentLang());
  });
}

function refreshLanguage() {
  applyChrome();
  paintStatus();
  paintFileSummary();
  renderApp();
  if (currentView !== "flow" || currentStep !== 1 || !importedRows.length) {
    return;
  }
  if (importProfile === "OASA") {
    renderOasaScreen();
  } else if (importProfile === "DEVICE") {
    renderDeviceScreen();
  } else {
    renderScreen();
  }
}

applyChrome();
loadStatus();
renderApp();
