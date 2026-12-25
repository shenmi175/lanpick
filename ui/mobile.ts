import { Upload } from "tus-js-client";
import { words as w, bytes } from "./common";
const root = document.querySelector("#root")!;
document.body.className = "phone";
root.innerHTML =
  '<main><header><strong><i>↓</i>轻收</strong><div id="receiveOptions" hidden><label><input type="checkbox" autocomplete="off" id="autoReceive">自动接收</label></div></header><div id="receiveHint" role="status" hidden>本页会自动下载电脑共享的文件。若浏览器拦截，请点「下载」。</div><div id="incoming" hidden></div><h1>发送到电脑</h1><p id="note">正在连接…</p><div hidden id="picker"><label class="primary">选择照片或视频<input hidden type="file" multiple accept="image/*,video/*"></label><label id="drop"><span>选择其他文件</span><span>' +
  w.drop +
  '</span><input hidden type="file" multiple></label><div id="dropHint" role="status"></div><div id="overlay" aria-hidden="true">' +
  w.release +
  '</div><p>继续上次传输？请重新选择原文件。接收端重启或地址变化后，请先重新配对。</p><h3>' +
  w.queue +
  '</h3><div id="list"></div></div><form hidden id="pair"><input id="pin" aria-label="六位连接码" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required placeholder="000000"><button class="primary">连接电脑</button></form><small>' +
  w.safe +
  "</small></main>";
const note = document.getElementById("note")!,
  picker = document.getElementById("picker")!;
let auth = "";
const pair = document.querySelector<HTMLFormElement>("#pair")!;
const pin = document.querySelector<HTMLInputElement>("#pin")!;
const submit = pair.querySelector("button")!;
function promptPair(message = "请输入接收方「轻收」窗口中的六位连接码。") {
  note.textContent = message;
  note.className = "";
  pair.hidden = false;
  picker.hidden = true;
}
const incoming = document.getElementById("incoming")!;
const options = document.getElementById("receiveOptions")!;
const autoReceive = document.querySelector<HTMLInputElement>("#autoReceive")!;
const receiveHint = document.getElementById("receiveHint")!;
const requested = new Set<string>();
let nextDownload: number | undefined;
function downloadPending() {
  clearTimeout(nextDownload);
  if (!autoReceive.checked) return;
  const links = incoming.querySelectorAll<HTMLAnchorElement>("a[download]");
  let index = 0;
  function next() {
    while (index < links.length) {
      const link = links[index++];
      if (requested.has(link.dataset.id!)) continue;
      link.click();
      nextDownload = window.setTimeout(next, 500);
      break;
    }
  }
  next();
}
autoReceive.onchange = () => {
  receiveHint.hidden = !autoReceive.checked;
  downloadPending();
};
let lastList = "";
async function refreshShares() {
  try {
    const response = await fetch("/api/shares", {
      headers: { Authorization: "Bearer " + auth },
      signal: AbortSignal.timeout(10000),
    });
    if (response.status === 401) {
      autoReceive.checked = false;
      options.hidden = receiveHint.hidden = true;
      clearTimeout(nextDownload);
      requested.clear();
      incoming.replaceChildren();
      incoming.hidden = true;
      lastList = "";
      promptPair("连接已失效，请重新配对。");
      return;
    }
    if (!response.ok) throw new Error();
    const data = await response.text();
    if (data !== lastList) {
      const files: { ID: string; Name: string; Size: number }[] = JSON.parse(data);
      const current = new Set(files.map((file) => file.ID));
      for (const id of requested) if (!current.has(id)) requested.delete(id);
      const expanded = incoming.querySelector("details")?.open ?? true;
      const group = document.createElement("details");
      group.open = expanded;
      const title = document.createElement("summary");
      title.textContent = "从电脑接收 · " + files.length + " 个文件";
      group.append(title);
      incoming.replaceChildren(group);
      for (const file of files) {
        const row = document.createElement("div");
        row.className = "line";
        const name = document.createElement("div");
        name.className = "flex";
        name.textContent = file.Name;
        const size = document.createElement("small");
        size.textContent = bytes(file.Size);
        name.append(size);
        const link = document.createElement("a");
        link.href = "/download/" + file.ID;
        link.dataset.id = file.ID;
        link.download = file.Name;
        link.textContent = "下载";
        link.onclick = () => {
          requested.add(file.ID);
        };
        row.append(name, link);
        group.append(row);
      }
      incoming.hidden = !files.length;
      lastList = data;
      downloadPending();
    }
  } catch {
    clearTimeout(nextDownload);
    lastList = "";
    incoming.hidden = false;
    incoming.textContent = "暂时无法获取电脑共享的文件，正在重试…";
  }
  window.setTimeout(refreshShares, 3000);
}
async function login(manual = false) {
  submit.disabled = true;
  try {
    let saved = "";
    try {
      saved = sessionStorage.auth || "";
    } catch {}
    const qr = location.hash.slice(1);
    const proof = manual ? pin.value : qr || saved;
    if (!proof) return promptPair();
    const endpoint = manual ? "pair" : qr ? "login" : "session";
    const r = await fetch("/api/" + endpoint, {
      method: endpoint === "session" ? "GET" : "POST",
      headers: { Authorization: "Bearer " + proof },
    });
    if (!r.ok)
      return promptPair(
        r.status === 429
          ? "尝试过多，请在一分钟后重试。"
          : manual
            ? "连接码错误或已过期，请查看接收方的新码。"
            : "连接已失效，请输入接收方的六位连接码。",
      );
    auth = endpoint === "session" ? saved : await r.text();
    try {
      sessionStorage.auth = auth;
    } catch {}
    history.replaceState(null, "", "/");
    pin.value = "";
    pair.hidden = true;
    note.textContent = "● 已连接 · " + location.host;
    note.className = "green";
    picker.hidden = false;
    options.hidden = false;
    refreshShares();
  } catch {
    promptPair("连接失败，请检查网络和接收方的状态。");
  } finally {
    submit.disabled = false;
  }
}
pair.onsubmit = (e) => {
  e.preventDefault();
  login(true);
};
login();
const all: Job[] = [];
function pump() {
  while (all.filter((j) => j.running).length < 2) {
    const j = all.find((j) => j.state == "queued");
    if (!j) return;
    j.start();
  }
}
class Job {
  state = "queued";
  running = false;
  key = "";
  id = "";
  offset = 0;
  hashed = 0;
  speed = 0;
  version = 0;
  worker?: Worker;
  upload?: Upload;
  el = document.createElement("div");
  last = 0;
  constructor(public file: File) {
    this.el.className = "job";
    this.el.innerHTML =
      "<b></b><progress></progress><small></small><div><button></button><button>取消</button></div>";
    this.el.querySelector("b")!.textContent = file.name;
    const [a, b] = this.el.querySelectorAll("button");
    a.onclick = () => {
      if (this.running || this.state == "queued") this.stop(false);
      else this.finish("queued");
    };
    b.onclick = () => this.stop(true);
    document.querySelector("#list")!.append(this.el);
    this.draw();
  }
  draw() {
    const p = this.el.querySelector("progress")!;
    p.max = this.file.size || 1;
    p.value =
      this.state == "done"
        ? p.max
        : this.state === "hash"
          ? this.hashed
          : this.offset;
    this.el.querySelector("small")!.textContent =
      (w[this.state] || this.state) +
      " · " +
      Math.floor((p.value / p.max) * 100) +
      "% · " +
      bytes(this.file.size) +
      (this.state === "sending" && this.speed > 0
        ? " · " + bytes(this.speed) + "/s"
        : "");
    this.el.querySelector("div")!.hidden = ["done", "cancel"].includes(
      this.state,
    );
    this.el.querySelector("button")!.textContent =
      this.running || this.state == "queued"
        ? w.pause
        : this.state == "paused"
          ? w.resume
          : w.retry;
  }
  finish(state: string) {
    this.version++;
    this.state = state;
    this.running = false;
    this.draw();
    pump();
  }
  headers() {
    return { Authorization: "Bearer " + auth, "X-Key": this.key };
  }
  async stop(cancel: boolean) {
    this.version++;
    this.worker?.terminate();
    await this.upload?.abort();
    if (cancel && this.key)
      try {
        await this.find();
        if (this.id) {
          let r = await fetch("/api/action/" + this.id + "?op=cancel", {
            method: "POST",
            headers: this.headers(),
          });
          if (!r.ok) throw Error();
        }
      } catch {
        this.finish("取消未确认，请在接收端清理");
        return;
      }
    this.finish(cancel ? "cancel" : "paused");
  }
  async find() {
    let r = await fetch(
      "/api/find?" +
        new URLSearchParams({
          name: this.file.name,
          size: String(this.file.size),
        }),
      { headers: this.headers() },
    );
    if (!r.ok) throw Error(r.status + "");
    this.id = await r.text();
  }
  async start() {
    this.running = true;
    const v = ++this.version;
    try {
      if (!this.key) {
        this.hashed = 0;
        this.state = "hash";
        this.draw();
        this.key = await new Promise<string>((ok, fail) => {
          const worker = (this.worker = new Worker("/hash.js"));
          worker.onmessage = (e) => {
            if (typeof e.data === "number") {
              this.hashed = e.data;
              this.draw();
              return;
            }
            worker.terminate();
            ok(e.data);
          };
          worker.onerror = fail;
          worker.postMessage(this.file);
        });
        if (!this.key) throw Error();
      }
      if (v != this.version) return;
      this.speed = 0;
      this.state = "sending";
      this.draw();
      if (!this.id) await this.find();
      if (v != this.version) return;
      const endpoint = location.origin + "/api/files/";
      let stamp = 0,
        base = 0;
      this.upload = new Upload(this.file, {
        endpoint: this.id ? null : endpoint,
        uploadUrl: this.id ? endpoint + this.id : null,
        storeFingerprintForResuming: false,
        chunkSize: 8388608,
        headers: this.headers(),
        metadata: { name: this.file.name },
        retryDelays: null,
        onUploadUrlAvailable: () => {
          if (this.upload?.url) this.id = this.upload.url.split("/").pop()!;
        },
        onProgress: (n) => {
          if (v == this.version) {
            const now = Date.now();
            if (!stamp || n < base) {
              stamp = now;
              base = n;
            } else if (now - stamp >= 1000) {
              this.speed = ((n - base) * 1000) / (now - stamp);
              stamp = now;
              base = n;
            }
            if (n > this.offset) this.attempts = 0;
            this.offset = n;
            if (Date.now() - this.last > 200) {
              this.draw();
              this.last = Date.now();
            }
          }
        },
        onSuccess: () => {
          if (v == this.version) this.finish("done");
        },
        onError: (e: any) => {
          if (v == this.version)
            this.failed(e.originalResponse?.getStatus(), v);
        },
      });
      this.upload.start();
    } catch (e: any) {
      if (v == this.version) this.failed(Number(e.message), v);
    }
  }
  attempts = 0;
  failed(code: number, v: number) {
    if (code == 410) return this.finish("cancel");
    if (code === 401) {
      promptPair("请重新配对，然后点重试继续。");
      return this.finish("授权已失效");
    }
    if (code == 507) return this.finish("请检查磁盘空间和保存权限后重试");
    if (code != 423 && ++this.attempts > 10) {
      this.attempts = 0;
      return this.finish("error");
    }
    this.state = code == 423 ? "接收端已暂停或正在写入" : "lost";
    this.draw();
    setTimeout(
      () => {
        if (this.version == v) this.start();
      },
      code == 423 ? 2500 : Math.min(10000, 1000 * this.attempts),
    );
  }
}
function enqueue(files: File[], skipped = false) {
  document.getElementById("dropHint")!.textContent = skipped ? w.skipped : "";
  for (const file of files) all.push(new Job(file));
  pump();
}
document.querySelectorAll<HTMLInputElement>("input[type=file]").forEach(
  (input) =>
    (input.onchange = () => {
      enqueue(Array.from(input.files || []));
      input.value = "";
    }),
);

let depth = 0;
function resetDrag() {
  depth = 0;
  picker.classList.remove("dragging");
}
window.addEventListener("dragenter", (event) => {
  if (!event.dataTransfer?.types.includes("Files")) return;
  event.preventDefault();
  depth++;
  if (!picker.hidden) picker.classList.add("dragging");
});
window.addEventListener("dragover", (event) => {
  if (!event.dataTransfer?.types.includes("Files")) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = picker.hidden ? "none" : "copy";
});
window.addEventListener("dragleave", () => {
  if (--depth <= 0) resetDrag();
});
window.addEventListener("dragend", resetDrag);
window.addEventListener("drop", (event) => {
  resetDrag();
  const data = event.dataTransfer;
  if (!data?.types.includes("Files")) return;
  event.preventDefault();
  if (picker.hidden || !auth) return;
  // Read the drag data synchronously, before the browser revokes access.
  const items = Array.from(data.items || []).filter((i) => i.kind === "file");
  if (!items.length) return enqueue(Array.from(data.files));
  const files: File[] = [];
  for (const item of items) {
    if (item.webkitGetAsEntry?.()?.isDirectory) continue;
    const file = item.getAsFile();
    if (file) files.push(file);
  }
  enqueue(files, files.length !== items.length);
});
