(() => {
  "use strict";
  const get = (id) => document.getElementById(id);
  const rows = get("rows");
  const wheel = get("wheel");
  const ctx = wheel.getContext("2d");
  const result = get("result");
  const spinner = get("spin");
  const exclude = get("exclude");
  const spinTime = get("spin-time");
  const presetFilter = get("preset-filter");
  const presetWinner = get("preset-winner");
  const fileInput = get("file");
  const status = get("status");
  const winnerModal = get("winner-modal");
  const winnerModalName = get("winner-modal-name");
  const winnerOk = get("winner-ok");
  const storageKey = "vong-quay-may-man-v1";
  const admin = location.hash === "#quan-ly";
  const tau = 2 * Math.PI;
  const colors = ["#ca183a","#f78c26","#832f93","#06669f","#167669","#c32e70","#a9292d","#6555af"];
  const previewNames = ["","","","","","","",""];
  const samples = [["Nguyễn Minh Anh", 4], ["Trần Hoàng Nam", 3], ["Lê Thanh Hà", 2], ["Phạm Gia Bảo", 1]];
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const defaultSpinSeconds = 6;
  const participant = (name = "", weight = "1") => ({ id: crypto.randomUUID(), name, weight: String(weight) });
  let seen;
  const initial = readStore();
  let { people, history, spinSeconds, presetId } = initial.state;
  seen = initial.raw;
  let spinning = false;
  let importing = false;
  let rotation = 0;
  let distribution = [];
  exclude.checked = initial.state.exclude;
  spinTime.value = spinSeconds;

  function validSpinTime(seconds) {
    return Number.isInteger(seconds) && seconds >= 1 && seconds <= 60;
  }

  function readStore() {
    let raw = null;
    let stored = {};
    try {
      raw = localStorage.getItem(storageKey);
      stored = JSON.parse(raw) || {};
    } catch {}
    const entries = Array.isArray(stored.people) && stored.people.length
      ? stored.people.map((person, index) => ({ ...person, id: person.id || "legacy-" + index }))
      : [participant()];
    const winners = Array.isArray(stored.history) ? stored.history.map((winner) => ({
      name: winner.name,
      personId: Object.hasOwn(winner, "personId") ? winner.personId : entries[winner.index]?.id ?? null,
      wonAt: typeof winner.wonAt === "string" ? winner.wonAt : ""
    })) : [];
    return { raw, state: {
      people: entries, history: winners, exclude: Boolean(stored.exclude), resetId: stored.resetId ?? null,
      spinSeconds: validSpinTime(stored.spinSeconds) ? stored.spinSeconds : defaultSpinSeconds,
      presetId: stored.presetId ?? null
    } };
  }

  function writeStore(state) {
    try {
      const serialized = JSON.stringify(state);
      localStorage.setItem(storageKey, serialized);
      seen = serialized;
      return true;
    } catch {
      if (admin) setStatus("Trình duyệt chưa cho phép lưu danh sách. Hai trang có thể không đồng bộ.", true);
      return false;
    }
  }

  function saveEditor(settings = {}) {
    const latest = readStore();
    if (latest.raw !== seen) {
      history = latest.state.history;
      renderHistory();
    }
    const state = { ...latest.state, people, history, exclude: exclude.checked, ...settings };
    const selected = people.find(({ id }) => id === state.presetId);
    if (!selected?.name.trim() || !(readWeight(selected.weight) > 0)
        || (state.exclude && history.some(({ personId }) => personId === state.presetId))) {
      state.presetId = null;
    }
    writeStore(state);
    ({ spinSeconds, presetId } = state);
  }

  function sync() {
    if (spinning || importing) return;
    const latest = readStore();
    if (latest.raw === seen) return;
    seen = latest.raw;
    const peopleChanged = JSON.stringify(people) !== JSON.stringify(latest.state.people);
    const settingsChanged = exclude.checked !== latest.state.exclude;
    const historyChanged = JSON.stringify(history) !== JSON.stringify(latest.state.history);
    if (peopleChanged) people = latest.state.people;
    history = latest.state.history;
    ({ spinSeconds, presetId } = latest.state);
    exclude.checked = latest.state.exclude;
    if (admin) {
      if (document.activeElement !== spinTime) spinTime.value = spinSeconds;
      if (peopleChanged) renderRows();
      else update();
      if (historyChanged) renderHistory();
    } else {
      if (peopleChanged || settingsChanged || historyChanged) resetWheel();
      update();
      setResult(latestWinner());
    }
  }

  function latestWinner() {
    const ids = new Set(people.map((person) => person.id));
    return history.findLast((winner) => ids.has(winner.personId));
  }

  function readWeight(value) {
    const clean = String(value).trim().replace(",", ".");
    if (!/^\+?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(clean)) return null;
    const number = Number(clean);
    return Number.isFinite(number) ? number : null;
  }

  function setStatus(message, error = false) {
    status.textContent = message;
    status.classList.toggle("error", error);
    status.hidden = !message;
  }

  function setResult(data) {
    result.replaceChildren();
    if (!data) {
      result.textContent = distribution.length ? "Sẵn sàng quay thưởng!" : "Đang chờ danh sách tham gia.";
      return;
    }
    const name = document.createElement("strong");
    name.textContent = data.name;
    result.append("Chúc mừng!", name);
  }

  function drawWheel(items) {
    ctx.clearRect(0, 0, 720, 720);
    const slices = items.length ? items : previewNames.map((name, index) => ({
      name, index, start: index / previewNames.length, end: (index + 1) / previewNames.length
    }));
    for (const item of slices) {
      const start = item.start * tau - Math.PI / 2;
      const end = item.end * tau - Math.PI / 2;
      const mid = (start + end) / 2;
      const shade = ctx.createRadialGradient(360, 360, 18, 360, 360, 362);
      shade.addColorStop(0, "#5d113e");
      shade.addColorStop(.44, colors[item.index % colors.length]);
      shade.addColorStop(1, colors[item.index % colors.length]);
      ctx.beginPath();
      ctx.moveTo(360, 360);
      ctx.arc(360, 360, 360, start, end);
      ctx.closePath();
      ctx.fillStyle = shade;
      ctx.fill();
      if (end - start >= .015) {
        ctx.strokeStyle = "#ffe3a6";
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      if (end - start < .064) continue;
      ctx.save();
      ctx.translate(360, 360);
      const flip = Math.cos(mid) < 0;
      ctx.rotate(flip ? mid + Math.PI : mid);
      ctx.textAlign = flip ? "left" : "right";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#fff8df";
      ctx.shadowColor = "#3b0b25";
      ctx.shadowBlur = 4;
      ctx.font = "700 28px Segoe UI, sans-serif";
      const label = Array.from(item.name);
      const printed = label.length > 24 ? label.slice(0, 23).join("") + "…" : item.name || "✦";
      ctx.fillText(printed, flip ? -318 : 318, 0, 222);
      ctx.restore();
    }
  }

  function renderParticipants(items, winnerId) {
    const list = get("participant-list");
    const count = get("participant-count");
    count.textContent = items.length;
    count.setAttribute("aria-label", items.length + " người");
    get("participant-empty").hidden = items.length > 0;
    list.hidden = !items.length;
    const entries = document.createDocumentFragment();
    for (const item of items) {
      const entry = document.createElement("li");
      entry.style.setProperty("--slice", colors[item.index % colors.length]);
      entry.textContent = item.name;
      if (item.id === winnerId) entry.setAttribute("aria-current", "true");
      entries.append(entry);
    }
    list.replaceChildren(entries);
  }

  function renderWinners() {
    const list = get("winner-list");
    const count = get("winner-count");
    count.textContent = history.length;
    count.setAttribute("aria-label", history.length + " người");
    get("winner-empty").hidden = history.length > 0;
    list.hidden = history.length === 0;
    const entries = document.createDocumentFragment();
    for (const winner of history) {
      const item = document.createElement("li");
      item.textContent = winner.name;
      entries.append(item);
    }
    list.replaceChildren(entries);
    list.scrollTop = list.scrollHeight;
  }

  function renderHistory() {
    get("history").hidden = history.length === 0;
    get("clear-winners").disabled = history.length === 0;
    get("export-winners").disabled = history.length === 0;
    get("history-title").textContent = "Lịch sử trúng thưởng (" + history.length + ")";
    const entries = history.slice().reverse().map((winner) => {
      const item = document.createElement("li");
      item.textContent = winner.name;
      return item;
    });
    get("history-list").replaceChildren(...entries);
  }

  function resetWheel() {
    rotation = 0;
    wheel.style.transition = "none";
    wheel.style.transform = "rotate(0deg)";
  }

  function update(redraw = true) {
    const won = new Set(history.map((winner) => winner.personId));
    const state = people.map((person, index) => ({
      id: person.id, index, name: person.name.trim(), weight: readWeight(person.weight),
      excluded: exclude.checked && won.has(person.id)
    }));
    const invalid = state.some(({ name, weight }) => name && weight === null);
    const active = state.filter(({ name, weight, excluded }) => name && weight > 0 && !excluded);
    distribution = active.map((item, index) => ({
      ...item, start: index / active.length, end: (index + 1) / active.length
    }));
    if (admin) {
      for (const entry of state) {
        const row = rows.children[entry.index];
        row.querySelector(".weight").setAttribute("aria-invalid", String(Boolean(entry.name && entry.weight === null)));
      }
      get("summary").textContent = invalid
        ? "Hãy nhập trọng số từ 0 trở lên cho các dòng có tên."
        : active.length + " người sẵn sàng cho lượt quay tiếp theo.";
      const counts = new Map();
      for (const item of active) counts.set(item.name, (counts.get(item.name) || 0) + 1);
      const query = normalizeHeader(presetFilter.value);
      const filtered = query
        ? active.filter(({ id, name }) => id === presetId || normalizeHeader(name).includes(query))
        : active;
      const options = filtered.map(({ name, id, index }) => new Option(
        counts.get(name) > 1 ? name + " (dòng " + (index + 1) + ")" : name, id
      ));
      const defaultOption = new Option(
        query && !options.length ? "Không tìm thấy người phù hợp" : "Quay ngẫu nhiên theo trọng số",
        ""
      );
      presetWinner.replaceChildren(defaultOption, ...options);
      presetWinner.value = active.some(({ id }) => id === presetId) ? presetId : "";
    } else {
      spinner.disabled = spinning || invalid || !distribution.length;
      wheel.parentElement.classList.toggle("ready", !spinner.disabled);
      if (redraw) {
        drawWheel(distribution);
        renderParticipants(distribution, latestWinner()?.personId);
        renderWinners();
      }
    }
  }

  function renderRows(focusIndex) {
    const fragment = document.createDocumentFragment();
    people.forEach((person, index) => {
      const row = document.createElement("div");
      row.className = "row";
      const name = document.createElement("input");
      name.value = person.name;
      name.placeholder = "Nhập họ và tên";
      name.autocomplete = "off";
      name.setAttribute("aria-label", "Họ và tên, dòng " + (index + 1));
      const weight = document.createElement("input");
      weight.className = "weight";
      weight.value = person.weight;
      weight.inputMode = "decimal";
      weight.setAttribute("aria-label", "Trọng số, dòng " + (index + 1));
      for (const [input, key] of [[name, "name"], [weight, "weight"]]) {
        input.addEventListener("input", () => {
          person[key] = input.value;
          saveEditor();
          update();
        });
      }
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "remove";
      remove.textContent = "×";
      remove.setAttribute("aria-label", "Xóa dòng " + (index + 1));
      remove.addEventListener("click", () => {
        people.splice(index, 1);
        if (!people.length) people.push(participant());
        saveEditor();
        renderRows(Math.min(index, people.length - 1));
      });
      row.append(name, weight, remove);
      fragment.append(row);
    });
    rows.replaceChildren(fragment);
    update();
    if (focusIndex !== undefined) rows.children[focusIndex].firstElementChild.focus();
  }

  function lockControls(locked) {
    document.querySelectorAll("#rows input,#rows button,#add,#demo,#clear,#import,#exclude,#reset-history,#clear-winners,#export-winners,#export-history,#spin-time,#preset-filter,#preset-winner")
      .forEach((control) => { control.disabled = locked; });
    if (!locked) {
      get("clear-winners").disabled = history.length === 0;
      get("export-winners").disabled = history.length === 0;
    }
    spinner.disabled = locked;
    wheel.parentElement.classList.toggle("ready", !spinner.disabled);
  }

  function replacePeople(entries) {
    people = entries;
    saveEditor();
    renderRows();
  }

  function normalizeHeader(value) {
    return String(value ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d").replace(/[^a-z0-9]+/g, " ").trim();
  }

  function readPeople(workbook) {
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    if (!sheet) throw new Error("File không có trang tính để nhập.");
    const table = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: true, defval: "", blankrows: true });
    const first = table.findIndex((row) => row.some((value) => String(value).trim() !== ""));
    if (first < 0) throw new Error("Trang tính đầu tiên không có dữ liệu.");
    const headers = table[first].map(normalizeHeader);
    const nameHeaders = ["ho va ten", "ho ten", "ten", "ten nguoi", "name", "full name", "participant"];
    const weightHeaders = ["trong so", "trong luong", "ti trong", "ty trong", "ti le", "ty le", "weight", "weights", "co hoi", "xac suat"];
    const headerName = headers.findIndex((text) => nameHeaders.includes(text));
    const headerWeight = headers.findIndex((text) => weightHeaders.includes(text));
    const hasHeader = headerName >= 0 || headerWeight >= 0;
    const nameColumn = headerName >= 0 ? headerName : headerWeight === 0 ? 1 : 0;
    const weightColumn = headerWeight >= 0 ? headerWeight : hasHeader ? -1 : 1;
    const firstData = first + Number(hasHeader);
    const firstSheetRow = sheet["!ref"] ? XLSX.utils.decode_range(sheet["!ref"]).s.r + 1 : 1;
    const entries = [];
    for (let index = firstData; index < table.length; index++) {
      const row = table[index];
      const name = String(row[nameColumn] ?? "").trim();
      const rawWeight = String(row[weightColumn] ?? "").trim();
      if (!name && !rawWeight) continue;
      const rowNumber = index + firstSheetRow;
      if (!name) throw new Error("Dòng " + rowNumber + " thiếu họ và tên.");
      const weight = rawWeight || "1";
      if (readWeight(weight) === null) throw new Error("Trọng số ở dòng " + rowNumber + " phải là số từ 0 trở lên.");
      entries.push(participant(name, weight));
    }
    if (!entries.length) throw new Error("Trang tính đầu tiên chưa có người tham gia.");
    return entries;
  }

  function randomBelow(limit) {
    if (limit === 1n) return 0n;
    const bitCount = (limit - 1n).toString(2).length;
    const bytes = new Uint8Array(Math.ceil(bitCount / 8));
    const mask = 255 >>> (8 * bytes.length - bitCount);
    for (;;) {
      crypto.getRandomValues(bytes);
      bytes[0] &= mask;
      let ticket = 0n;
      for (const byte of bytes) ticket = (ticket << 8n) | BigInt(byte);
      // Discard extra bit patterns so every ticket has the same chance.
      if (ticket < limit) return ticket;
    }
  }

  function chooseWeightedWinner(items) {
    if (items.length === 1) return items[0];
    const parts = items.map(({ weight }) => {
      const [mantissa, exponent = "0"] = String(weight).split("e");
      const [integer, fraction = ""] = mantissa.split(".");
      return { units: BigInt(integer + fraction), power: Number(exponent) - fraction.length };
    });
    const base = parts.reduce((minimum, part) => Math.min(minimum, part.power), Infinity);
    const weights = parts.map(({ units, power }) => units * 10n ** BigInt(power - base));
    const total = weights.reduce((sum, weight) => sum + weight, 0n);
    let ticket = randomBelow(total);
    const winningIndex = weights.findIndex((weight) => {
      ticket -= weight;
      return ticket < 0n;
    });
    return items[winningIndex];
  }

  function showWinnerPopup(name) {
    winnerModalName.textContent = name;
    winnerModal.hidden = false;
    winnerOk.focus();
  }

  function closeWinnerPopup() {
    winnerModal.hidden = true;
  }

  winnerOk.addEventListener("click", closeWinnerPopup);
  window.addEventListener("keydown", (event) => {
    if (!winnerModal.hidden && event.key === "Escape") closeWinnerPopup();
  });

  function celebrate() {
    if (reducedMotion.matches) return;
    const confetti = get("confetti");
    const pieces = Array.from({ length: 38 }, (_, index) => {
      const piece = document.createElement("span");
      piece.style.left = Math.random() * 100 + "%";
      piece.style.animationDelay = Math.random() * .35 + "s";
      piece.style.background = ["#ffe193","#ff5e7c","#ff9e36","#62cee6","#ad7dff"][index % 5];
      piece.style.setProperty("--drift", (Math.random() * 170 - 85) + "px");
      return piece;
    });
    confetti.replaceChildren(...pieces);
    setTimeout(() => pieces.forEach((piece) => piece.remove()), 2300);
  }

  get("add").addEventListener("click", () => {
    people.push(participant());
    saveEditor();
    renderRows(people.length - 1);
  });
  get("demo").addEventListener("click", () => {
    if (people.some((person) => person.name.trim()) && !confirm("Thay danh sách hiện tại bằng danh sách mẫu?")) return;
    replacePeople(samples.map(([name, weight]) => participant(name, weight)));
    setStatus("Đang dùng danh sách mẫu.");
  });
  get("clear").addEventListener("click", () => {
    if (people.some((person) => person.name.trim()) && !confirm("Xóa tất cả người trong danh sách hiện tại?")) return;
    replacePeople([participant()]);
    setStatus("");
    rows.firstElementChild.firstElementChild.focus();
  });
  exclude.addEventListener("change", () => {
    saveEditor();
    update();
  });
  spinTime.addEventListener("change", () => {
    const duration = spinTime.valueAsNumber;
    if (!validSpinTime(duration)) {
      spinTime.value = spinSeconds;
      setStatus("Hãy nhập thời gian từ 1 đến 60 giây.", true);
      return;
    }
    saveEditor({ spinSeconds: duration });
    setStatus("");
  });
  presetFilter.addEventListener("input", () => update());
  presetWinner.addEventListener("change", () => saveEditor({ presetId: presetWinner.value || null }));
  function clearWinnersHistory(focusTarget) {
    if (!history.length) return;
    if (!confirm("Bạn đã xuất (export) danh sách trúng thưởng ra Excel chưa?\n\nNhấn OK nếu bạn ĐÃ xuất file và muốn tiếp tục xóa, hoặc nhấn Hủy để quay lại xuất file trước.")) return;
    if (!confirm("Xác nhận xóa toàn bộ danh sách trúng thưởng vòng quay? Những người đã trúng sẽ có thể tham gia quay lại.")) return;
    const { state } = readStore();
    const reset = { ...state, history: [], resetId: crypto.randomUUID() };
    if (!writeStore(reset)) return;
    ({ people, history, spinSeconds, presetId } = reset);
    exclude.checked = reset.exclude;
    renderRows();
    renderHistory();
    setStatus("Đã xóa danh sách trúng thưởng vòng quay.");
    if (focusTarget) focusTarget.focus();
  }

  function exportWinners() {
    sync();
    if (!history.length) {
      setStatus("Chưa có người trúng thưởng để xuất file.", true);
      return;
    }
    const workbook = XLSX.utils.book_new();
    const sheetData = [
      ["STT", "Họ và tên", "Thời gian trúng"],
      ...history.map((winner, index) => [index + 1, winner.name, winner.wonAt || ""])
    ];
    const sheet = XLSX.utils.aoa_to_sheet(sheetData);
    sheet["!cols"] = [{ wch: 8 }, { wch: 30 }, { wch: 22 }];
    XLSX.utils.book_append_sheet(workbook, sheet, "Trúng thưởng");
    const now = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    const dateTag = now.getFullYear() + "-" + pad(now.getMonth() + 1) + "-" + pad(now.getDate());
    XLSX.writeFile(workbook, "Danh-sach-trung-thuong-" + dateTag + ".xlsx");
    setStatus("Đã xuất danh sách " + history.length + " người trúng thưởng ra Excel.");
  }

  get("reset-history").addEventListener("click", () => clearWinnersHistory(exclude));
  get("clear-winners").addEventListener("click", () => clearWinnersHistory(exclude));
  get("export-winners").addEventListener("click", exportWinners);
  get("export-history").addEventListener("click", exportWinners);
  get("import").addEventListener("click", () => fileInput.click());
  fileInput.addEventListener("change", async () => {
    const selected = fileInput.files[0];
    fileInput.value = "";
    if (!selected || spinning || importing) return;
    importing = true;
    lockControls(true);
    setStatus("Đang đọc file…");
    try {
      if (!/\.(xlsx|xls|csv)$/i.test(selected.name)) throw new Error("Hãy chọn file .xlsx, .xls hoặc .csv.");
      const workbook = XLSX.read(await selected.arrayBuffer(), { raw: true, sheets: 0 });
      const entries = readPeople(workbook);
      replacePeople(entries);
      setStatus("Đã nhập " + entries.length + " người từ " + selected.name + ".");
    } catch (error) {
      setStatus("Không thể nhập file. " + (error.message || "Hãy kiểm tra lại định dạng Excel."), true);
    } finally {
      importing = false;
      lockControls(false);
      update();
    }
  });
  get("template").addEventListener("click", () => {
    const workbook = XLSX.utils.book_new();
    const sample = XLSX.utils.aoa_to_sheet([["Họ và tên", "Trọng số"], ...samples]);
    sample["!cols"] = [{ wch: 27 }, { wch: 12 }];
    XLSX.utils.book_append_sheet(workbook, sample, "Danh sách");
    XLSX.writeFile(workbook, "Mau-danh-sach-quay-thuong.xlsx");
  });
  wheel.parentElement.addEventListener("click", () => spinner.click());
  spinner.addEventListener("click", () => {
    sync();
    if (spinner.disabled || spinning) return;
    const distributionAtSpin = distribution;
    const { state: settingsAtSpin } = readStore();
    const resetAtSpin = settingsAtSpin.resetId;
    const selected = distributionAtSpin.find(({ id }) => id === settingsAtSpin.presetId);
    const winner = selected || chooseWeightedWinner(distributionAtSpin);
    if (selected) writeStore({ ...settingsAtSpin, presetId: null });
    const shortSpin = reducedMotion.matches;
    const duration = settingsAtSpin.spinSeconds * 1000;
    spinning = true;
    lockControls(true);
    drawWheel(distributionAtSpin);
    renderParticipants(distributionAtSpin);
    result.textContent = "Đang quay…";
    spinner.textContent = "Đang quay…";
    const sliceOffset = 0.12 + Math.random() * 0.76;
    const stopAngle = (winner.start + (winner.end - winner.start) * sliceOffset) * 360;
    const target = ((360 - stopAngle) % 360 + 360) % 360;
    const distance = (target - rotation % 360 + 360) % 360;
    const travel = shortSpin && distance > 180 ? distance - 360 : distance;
    wheel.style.transition = "none";
    wheel.style.transform = "rotate(" + rotation % 360 + "deg)";
    wheel.getBoundingClientRect();
    const seconds = duration / 1000;
    const turns = shortSpin ? 1 : Math.max(5, Math.round(seconds * 2.5 + 3));
    rotation = rotation % 360 + 360 * turns + travel;
    wheel.style.transition = "transform " + duration + "ms cubic-bezier(.12,.85,.22,1)";
    wheel.style.transform = "rotate(" + rotation + "deg)";
    setTimeout(() => {
      const latest = readStore();
      spinning = false;
      lockControls(false);
      spinner.textContent = "✦   Quay ngay";
      if (latest.state.resetId !== resetAtSpin) {
        sync();
        return;
      }
      if (latest.raw !== seen) {
        ({ people, history } = latest.state);
        exclude.checked = latest.state.exclude;
      }
      const entry = { personId: winner.id, name: winner.name, wonAt: new Date().toLocaleString("vi-VN") };
      history.push(entry);
      writeStore({ ...latest.state, people, history, exclude: exclude.checked });
      setResult(entry);
      renderParticipants(distributionAtSpin, entry.personId);
      renderWinners();
      celebrate();
      showWinnerPopup(entry.name);
      update(false);
    }, duration + 45);
  });

  document.body.classList.toggle("is-public", !admin);
  get("admin-page").hidden = !admin;
  get("admin-title").hidden = !admin;
  get("public-page").hidden = admin;
  get("public-title").hidden = admin;
  if (admin) {
    document.title = "Quản lý quay thưởng";
    renderRows();
    renderHistory();
  } else {
    update();
    setResult(latestWinner());
  }
  window.addEventListener("hashchange", () => location.reload());
  window.addEventListener("storage", sync);
  window.addEventListener("focus", sync);
  window.addEventListener("pageshow", sync);
  setInterval(sync, 500);
})();
