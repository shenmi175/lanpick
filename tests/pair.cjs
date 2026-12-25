const { chromium } = require("playwright");
const { spawn } = require("node:child_process");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { createInterface } = require("node:readline");
const assert = require("node:assert/strict");
(async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "lanpick-pair-"));
  const proc = spawn("bin/receiver", ["-addr", "127.0.0.1:0", "-root", temp]);
  let warnings = false;
  proc.stderr.on("data", (b) => {
    if (/Network(Control|Timeout)Error/.test(b.toString())) warnings = true;
  });
  let b;
  try {
    const lines = createInterface({ input: proc.stdout })[
      Symbol.asyncIterator
    ]();
    const url = (await lines.next()).value,
      pin = (await lines.next()).value;
    const origin = new URL(url).origin;
    assert.match(pin, /^\d{6}$/);
    b = await chromium.launch({
      executablePath: process.env.CHROME,
      args: ["--no-proxy-server"],
    });
    const p = await b.newPage({
      viewport: { width: 360, height: 800 },
      hasTouch: true,
      isMobile: true,
    });
    p.on("pageerror", console.error);
    p.on("response", (r) => console.log(r.status(), new URL(r.url()).pathname));
    p.setDefaultTimeout(8000);
    await p.goto(origin);
    await p.fill("#pin", pin === "000000" ? "999999" : "000000");
    await p.click("#pair button");
    await p.getByText(/连接码错误/).waitFor();
    await p.fill("#pin", pin);
    await p.click("#pair button");
    await p.waitForSelector("#picker");
    await p.reload();
    await p.waitForSelector("#picker");
    const buffer = Buffer.alloc(9000000, 3);
    // Use a real file so Playwright need not serialize 9 MB over CDP.
    const source = path.join(temp, "pair.bin");
    fs.writeFileSync(source, buffer);
    await p.locator("input[type=file]").last().setInputFiles(source);
    try {
      await p.getByText(/已完成/).waitFor({ timeout: 25000 });
    } finally {
      console.log(await p.locator("body").innerText());
    }
    assert.ok(
      fs.readFileSync(path.join(temp, "received", "pair.bin")).equals(buffer),
    );
    const qr = await b.newPage();
    const cdp = await qr.context().newCDPSession(qr);
    const names = ["相册 1.jpg", "clip.mp4", "notes.txt"];
    const files = names.map((name, i) => {
      const file = path.join(temp, name);
      fs.writeFileSync(file, Buffer.alloc(8193 + i, i + 2));
      return file;
    });
    const folder = fs.mkdtempSync(path.join(temp, "folder-"));
    async function drag(type) {
      await cdp.send("Input.dispatchDragEvent", {
        type, x: 100, y: 220,
        data: { items: [], files: [...files, folder], dragOperationsMask: 1 },
      });
    }
    await qr.goto(origin);
    await qr.waitForSelector("#pin");
    await drag("dragEnter");
    await drag("dragOver");
    await drag("drop");
    assert.equal(await qr.locator(".job").count(), 0);
    assert.equal(qr.url(), origin + "/");
    await qr.goto("about:blank");
    await qr.goto(url);
    await qr.waitForSelector("#picker", { timeout: 8000 });
    await drag("dragEnter");
    await drag("dragOver");
    await qr.waitForSelector("#overlay", { timeout: 3000 });
    await drag("drop");
    await qr.waitForSelector("#overlay", { state: "hidden" });
    await qr.getByText(/已跳过文件夹/).waitFor({ timeout: 3000 });
    await qr.getByText(/已完成/).nth(2).waitFor({ timeout: 10000 });
    assert.equal(await qr.locator(".job").count(), 3);
    for (const name of names) {
      assert.ok(fs.readFileSync(path.join(temp, "received", name))
        .equals(fs.readFileSync(path.join(temp, name))));
    }
    console.log("Unpaired drop blocked, folder skipped, 3 dropped files verified");
    assert.equal(warnings, false);
    console.log(
      "PIN error, pairing, refresh, upload integrity and QR login passed",
    );
  } finally {
    proc.kill();
    if (b) await b.close();
    fs.rmSync(temp, { recursive: true, force: true });
  }
})();
