"use strict";

const DEMO_MOD = {
  version: 2,
  id: "sample-blue-outfit",
  title: "예시 · 푸른 작업복",
  guest: { id: "momo" },
  portrait: {
    lower: { file: "mod-demo-uniform.png", clip: [59, 0, 0, 0] },
    upper: { file: "mod-demo-uniform.png", clip: [31, 0, 39, 0] },
  },
  courses: {
    massage: { cover: { file: "mod-demo-full-massage-towel.png", clip: [87, 24, 1, 25] } },
  },
};

const outfitSlots = ["underlay", "shoes", "lower", "upper", "accessory", "overcoat"];
const courseSlots = ["background", "base", "body", ...outfitSlots, "cover", "foreground"];
const roomSlots = ["background", "foreground"];
const moods = ["calm", "delighted", "thoughtful"];

function requireRecord(value, label) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`${label} 항목은 JSON 객체여야 해요.`);
  return value;
}

function modId(value) {
  return typeof value === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
}

function modLabel(value) {
  return typeof value === "string" && value.trim() ? value.trim() : "";
}

function numberIn(value, min, max, label) {
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new Error(`${label} 값은 ${min}~${max} 사이의 숫자로 적어 주세요.`);
  }
  return value;
}

function imageLayer(value, resolve) {
  // null explicitly clears a built-in layer; a missing property keeps its fallback.
  if (value === null) return null;
  const spec = typeof value === "string" ? { file: value } : requireRecord(value, "그림");
  if (typeof spec.file !== "string" || !/^[^/\\]+\.(png|webp|jpe?g)$/i.test(spec.file)) {
    throw new Error("그림은 같은 폴더에 있는 PNG, WebP 또는 JPEG 파일 이름으로 지정해 주세요.");
  }
  const layer = { src: resolve(spec.file) };
  for (const key of ["x", "y", "width", "height"]) {
    if (!Object.hasOwn(spec, key)) continue;
    const size = key === "width" || key === "height";
    layer[key] = numberIn(spec[key], size ? 1 : -200, size ? 400 : 200, key);
  }
  if (Object.hasOwn(spec, "clip")) {
    if (!Array.isArray(spec.clip) || spec.clip.length !== 4) throw new Error("clip은 [위, 오른쪽, 아래, 왼쪽] 값 네 개를 받습니다.");
    layer.clip = spec.clip.map((value) => numberIn(value, 0, 100, "clip"));
  }
  return layer;
}

function modLayers(value, keys, resolve, label) {
  if (value === undefined) return {};
  const source = requireRecord(value, label);
  if (Object.keys(source).some((key) => !keys.includes(key))) throw new Error(`${label}에 지원하지 않는 레이어 이름이 있어요.`);
  return Object.fromEntries(Object.entries(source).map(([key, layer]) => [key, imageLayer(layer, resolve)]));
}

function pointFromMod(value) {
  const pos = requireRecord(value, "작업 지점");
  const result = { x: numberIn(pos.x, 0, 100, "x"), y: numberIn(pos.y, 0, 100, "y") };
  if (pos.radius !== undefined) result.radius = numberIn(pos.radius, 1, 20, "radius");
  return result;
}

function courseControls(value, service) {
  if (value === undefined) return undefined;
  const source = requireRecord(value, "controls");
  const entries = Object.entries(source);
  if (entries.length !== 1 || !["spots", "strokes", "routes"].includes(entries[0][0])) {
    throw new Error("controls에는 이 코스의 spots, strokes, routes 중 하나를 적어 주세요.");
  }
  const [kind, geometry] = entries[0];
  const original = service[kind];
  if (!original || !Array.isArray(geometry) || geometry.length !== original.length) {
    throw new Error(`${service.title}의 작업 단계 수는 기본 코스와 같아야 해요.`);
  }
  return { [kind]: geometry.map((shape, index) => {
    const base = original[index];
    if (kind === "spots") return { ...base, ...pointFromMod(shape) };
    const path = requireRecord(shape, "경로");
    const start = pointFromMod(path.start);
    if (kind === "strokes") return { start, end: pointFromMod(path.end) };
    if (!Array.isArray(path.targets) || !path.targets.length) throw new Error("드래그 경로에는 목표 지점이 하나 이상 필요해요.");
    const { circle, ...route } = base;
    return { ...route, start, targets: path.targets.map(pointFromMod) };
  }) };
}

function parseSalonMod(raw, resolve) {
  requireRecord(raw, "manifest");
  if (![1, 2].includes(raw.version) || !modId(raw.id) || !modLabel(raw.title)) {
    throw new Error("manifest에 version 1 또는 2와 영문 id, 모드 제목 title을 적어 주세요.");
  }
  const guestSource = requireRecord(raw.guest, "guest");
  if (!modId(guestSource.id)) throw new Error("guest.id에 영문 소문자, 숫자, 하이픈을 사용해 주세요.");
  const original = guests.find((guest) => guest.id === guestSource.id);
  const guest = { id: guestSource.id };
  if (modLabel(guestSource.name)) guest.name = modLabel(guestSource.name);
  if (modLabel(guestSource.role)) guest.role = modLabel(guestSource.role);
  const { expressions, ...portraitLayers } = requireRecord(raw.portrait ?? {}, "portrait");
  const portrait = modLayers(portraitLayers, ["body", ...outfitSlots], resolve, "portrait");
  portrait.expressions = modLayers(expressions, moods, resolve, "expressions");
  if (!original && (!guest.name || !portrait.body)) throw new Error("새 손님에는 guest.name과 portrait.body 그림이 필요해요.");
  if (!original) guest.role ||= "손님";

  const scenes = {};
  for (const [stage, layers] of Object.entries(requireRecord(raw.scenes ?? {}, "scenes"))) {
    if (stage !== "reception" && stage !== "checkout") throw new Error("scenes에는 reception과 checkout을 사용할 수 있어요.");
    scenes[stage] = modLayers(layers, roomSlots, resolve, stage);
  }
  const courses = {};
  for (const [id, art] of Object.entries(requireRecord(raw.courses ?? {}, "courses"))) {
    if (!Object.hasOwn(services, id)) throw new Error(`등록된 코스가 아니에요. ${id}`);
    const { controls, ...layers } = requireRecord(art, id);
    const legacy = id === "massage" && raw.version === 1 ? upperBodyMassage : null;
    const geometry = courseControls(controls, legacy ? { ...services[id], ...legacy } : services[id]);
    courses[id] = {
      layers: modLayers(layers, courseSlots, resolve, id),
      controls: legacy ? { ...legacy, ...geometry } : geometry,
    };
  }
  return { id: raw.id, title: modLabel(raw.title), guest, art: { portrait, scenes, courses } };
}

async function validRaster(file) {
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const has = (values, offset = 0) => values.every((byte, index) => bytes[offset + index] === byte);
  return has([137, 80, 78, 71, 13, 10, 26, 10]) || has([255, 216, 255])
    || (has([82, 73, 70, 70]) && has([87, 69, 66, 80], 8));
}

function openModStore() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("moonleaf-salon-mods", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("packs", { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = request.onblocked = () => reject(new Error("모드 저장소를 열 수 없어요."));
  });
}

function modStore(database, mode, useStore) {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction("packs", mode);
    const request = useStore(transaction.objectStore("packs"));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = transaction.onerror = () => reject(transaction.error);
  });
}

class ModLibrary {
  #packs = new Map();
  #retired = [];
  #database;
  #ready;

  constructor() {
    this.#ready = this.#restore();
  }

  get ready() { return this.#ready; }
  get packs() { return [...this.#packs.values()]; }

  async #restore() {
    const failed = [];
    try {
      this.#database = await openModStore();
      const records = await modStore(this.#database, "readonly", (store) => store.getAll());
      records.sort((a, b) => a.installed - b.installed);
      for (const record of records) {
        try {
          this.#commit(await this.#load(record));
        } catch {
          failed.push(record.id);
        }
      }
    } catch {
      this.#database = undefined;
    }
    return failed;
  }

  async installDemo() {
    await this.#ready;
    return this.#install({ id: DEMO_MOD.id, raw: DEMO_MOD, sample: true, installed: Date.now() });
  }

  async installFiles(files) {
    await this.#ready;
    const selected = Array.from(files);
    const manifests = selected.filter((file) => file.name.toLowerCase() === "manifest.json");
    if (manifests.length !== 1) throw new Error("manifest.json 하나와 이 모드에서 쓰는 그림을 함께 선택해 주세요.");
    let raw;
    try {
      raw = JSON.parse((await manifests[0].text()).replace(/^\uFEFF/, ""));
    } catch {
      throw new Error("manifest.json을 읽을 수 없어요. JSON 문법을 확인해 주세요.");
    }
    if (raw?.id === DEMO_MOD.id) throw new Error("샘플과 다른 모드 id를 사용해 주세요.");
    return this.#install({ id: raw?.id, raw, files: selected.filter((file) => file !== manifests[0]), installed: Date.now() });
  }

  async #load(record) {
    const assets = new Map();
    const urls = new Map();
    for (const file of record.files ?? []) {
      if (assets.has(file.name)) throw new Error(`이름이 같은 파일이 여러 장 있어요. ${file.name}`);
      assets.set(file.name, file);
    }
    const resolve = (name) => {
      if (record.sample) return "assets/" + name;
      const file = assets.get(name);
      if (!file) throw new Error(`선택한 파일 중에 '${name}'이 없어요.`);
      if (!urls.has(name)) urls.set(name, URL.createObjectURL(file));
      return urls.get(name);
    };
    try {
      const pack = parseSalonMod(record.sample ? DEMO_MOD : record.raw, resolve);
      await Promise.all([...urls].map(async ([name, url]) => {
        if (!await validRaster(assets.get(name))) throw new Error(`PNG, WebP 또는 JPEG 그림을 확인해 주세요. ${name}`);
        const image = new Image();
        image.src = url;
        try { await image.decode(); }
        catch { throw new Error(`그림을 열 수 없어요. ${name}`); }
      }));
      return { ...pack, urls: [...urls.values()] };
    } catch (error) {
      for (const url of urls.values()) URL.revokeObjectURL(url);
      throw error;
    }
  }

  async #install(record) {
    const pack = await this.#load(record);
    this.#commit(pack);
    const saved = await this.#save((store) => store.put(record));
    return { pack, saved };
  }

  #commit(pack) {
    const old = this.#packs.get(pack.id);
    if (old) this.#retired.push(old);
    this.#packs.delete(pack.id);
    this.#packs.set(pack.id, pack);
  }

  async remove(id) {
    const pack = this.#packs.get(id);
    if (!pack) return false;
    this.#packs.delete(id);
    this.#retired.push(pack);
    return this.#save((store) => store.delete(id));
  }

  async prioritize(pack) {
    this.#packs.delete(pack.id);
    this.#packs.set(pack.id, pack);
    await this.#save((store) => {
      const request = store.get(pack.id);
      request.onsuccess = () => {
        if (request.result) store.put({ ...request.result, installed: Date.now() });
      };
      return request;
    });
  }

  async #save(write) {
    if (!this.#database) return false;
    try {
      await modStore(this.#database, "readwrite", write);
      return true;
    } catch {
      return false;
    }
  }

  releaseUnused(guestArt) {
    this.#retired = this.#retired.filter((pack) => {
      if (pack.art === guestArt) return true;
      for (const url of pack.urls) URL.revokeObjectURL(url);
      return false;
    });
  }
}

const defaultBody = { src: "assets/momo-standing.png" };

function configureArtImage(image, layer) {
  image.hidden = !layer;
  if (!layer) {
    image.removeAttribute("src");
    return;
  }
  if (image.getAttribute("src") !== layer.src) image.src = layer.src;
  image.style.setProperty("--art-x", (layer.x ?? 0) + "%");
  image.style.setProperty("--art-y", (layer.y ?? 0) + "%");
  image.style.setProperty("--art-width", (layer.width ?? 100) + "%");
  image.style.setProperty("--art-height", (layer.height ?? 100) + "%");
  image.style.clipPath = layer.clip ? `inset(${layer.clip.map((n) => n + "%").join(" ")})` : "";
}

function renderArtLayers(container, layers) {
  const active = layers.filter(([, layer]) => layer);
  const signature = JSON.stringify(active);
  if (container.dataset.art === signature) return;
  container.dataset.art = signature;
  container.replaceChildren(...active.map(([slot, layer]) => {
    const image = document.createElement("img");
    image.className = "art-layer";
    image.dataset.slot = slot;
    image.alt = "";
    configureArtImage(image, layer);
    return image;
  }));
}

function escapeModLabel(label) {
  return String(label).replace(/[&<>"']/g, (symbol) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[symbol]);
}

class ModControls {
  #library;
  #onChange;
  #dialog = document.querySelector("#mod-dialog");
  #input = document.querySelector("#mod-files");
  #notice = document.querySelector("#mod-notice");
  #list = document.querySelector("#mod-list");
  #preview = document.querySelector("#mod-preview");
  #busy = false;

  constructor(library, onChange) {
    this.#library = library;
    this.#onChange = onChange;
    document.querySelector("#mod-open").addEventListener("click", () => this.#dialog.showModal());
    this.#dialog.addEventListener("click", (event) => this.#click(event));
    this.#input.addEventListener("change", () => {
      if (!this.#input.files.length) return;
      this.#performInstall(() => this.#library.installFiles(this.#input.files));
    });
    library.ready.then((failed) => {
      this.#refresh();
      if (failed.length) this.#notice.textContent = "일부 저장 모드를 불러오지 못했어요. 파일을 다시 가져올 수 있어요.";
    });
  }

  async #click(event) {
    const button = event.target.closest("button");
    if (!button || this.#busy) return;
    if (button.dataset.modAction === "pick") this.#input.click();
    if (button.dataset.modAction === "demo") this.#performInstall(() => this.#library.installDemo());
    const pack = this.#library.packs.find(({ id }) => id === button.dataset.id);
    if (!pack) return;
    if (button.dataset.modAction === "use") {
      this.#busy = true;
      await this.#library.prioritize(pack);
      this.#refresh(pack);
      this.#notice.textContent = "접수할 손님으로 골랐어요. 코스 진행 중이면 다음 손님부터 적용돼요.";
      this.#busy = false;
    }
    if (button.dataset.modAction === "remove") {
      this.#busy = true;
      const saved = await this.#library.remove(pack.id);
      this.#refresh();
      this.#notice.textContent = saved ? "모드 적용을 해제했어요." : "현재 창에서 모드 적용을 해제했어요.";
      this.#busy = false;
    }
  }

  async #performInstall(install) {
    if (this.#busy) return;
    this.#busy = true;
    this.#notice.textContent = "모드와 그림을 불러오는 중이에요.";
    try {
      const { pack, saved } = await install();
      this.#refresh(pack);
      this.#notice.textContent = saved ? `${pack.title} 모드를 적용하고 저장했어요.` : `${pack.title} 모드를 현재 창에 적용했어요.`;
    } catch (error) {
      this.#notice.textContent = error.message;
    } finally {
      this.#input.value = "";
      this.#busy = false;
    }
  }

  #refresh(selected) {
    const packs = this.#library.packs;
    this.#list.innerHTML = packs.length ? packs.map((pack) => `<li>
      <strong>${escapeModLabel(pack.title)}</strong>
      <div><button type="button" data-mod-action="use" data-id="${pack.id}">이 손님 접수</button>
      <button type="button" data-mod-action="remove" data-id="${pack.id}">해제</button></div>
    </li>`).join("") : "<li>불러온 모드가 없어요.</li>";
    this.#onChange(packs, selected?.guest.id);
    const latest = selected ?? packs.at(-1);
    this.#preview.hidden = !latest;
    if (latest) {
      const body = latest.art.portrait;
      const layers = [["body", Object.hasOwn(body, "body") ? body.body : defaultBody]];
      renderArtLayers(this.#preview, [...layers, ...outfitSlots.map((slot) => [slot, body[slot]])]);
    } else {
      renderArtLayers(this.#preview, []);
    }
  }
}
