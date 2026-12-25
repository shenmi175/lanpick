const { chromium } = require("playwright");
const { spawn } = require("node:child_process");
const { createInterface } = require("node:readline");
const fs = require("node:fs");
const assert = require("node:assert/strict");

(async () => {
  const proc = spawn("go", ["run", "tests/share.go"], {
    stdio: ["pipe", "pipe", "inherit"],
  });
  let browser;
  try {
    const lines = createInterface({ input: proc.stdout })[
      Symbol.asyncIterator
    ]();
    const url = (await lines.next()).value;
    assert.ok(url);
    browser = await chromium.launch({
      executablePath: process.env.CHROME,
      args: ["--no-proxy-server"],
    });
    const page = await browser.newPage({
      viewport: { width: 360, height: 800 },
      isMobile: true,
      hasTouch: true,
    });
    page.setDefaultTimeout(10000);
    await page.goto(url).catch(() => {
      throw new Error("Pairing page failed");
    });
    if (process.env.LANPICK_TEST_OVERLAY) {
      assert.notEqual(new URL(url).hostname, "127.0.0.1");
      await page.locator("#picker").waitFor();
      await page
        .locator("input[type=file]")
        .last()
        .setInputFiles({
          name: "overlay-test.txt",
          mimeType: "text/plain",
          buffer: Buffer.from("LanPick upload"),
        });
      await page.getByText(/已完成/).waitFor();
    }
    const link = page.getByRole("link", { name: "下载" });
    const [file] = await Promise.all([
      page.waitForEvent("download"),
      link.click(),
    ]);
    assert.equal(file.suggestedFilename(), "测试 文件.txt");
    assert.equal(fs.readFileSync(await file.path(), "utf8"), "LanPick");
    proc.stdin.write("x");
    if (process.env.LANPICK_TEST_OVERLAY) {
      assert.equal((await lines.next()).value, "upload verified");
    }
    await link.waitFor({ state: "detached" });
    const auto = page.getByRole("checkbox", { name: "自动接收" });
    assert.equal(await auto.isChecked(), false);
    const hint = page.locator("#receiveHint");
    assert.ok(await hint.isHidden());
    const downloads = [];
    page.on("download", (item) => downloads.push(item.suggestedFilename()));
    await auto.check();
    assert.ok(await hint.isVisible());
    const pending = page.waitForEvent("download");
    proc.stdin.write("a");
    const received = await pending;
    assert.equal(fs.readFileSync(await received.path(), "utf8"), "自动.txt");
    await auto.uncheck();
    assert.ok(await hint.isHidden());
    proc.stdin.write("b");
    await page.getByText("手动.txt").waitFor();
    assert.deepEqual(downloads, ["自动.txt"]);
    const existing = page.waitForEvent("download");
    await auto.check();
    assert.equal((await existing).suggestedFilename(), "手动.txt");
    await page.waitForResponse((r) => r.url().endsWith("/api/shares"));
    assert.deepEqual(downloads, ["自动.txt", "手动.txt"]);
    await page.reload();
    await link.first().waitFor();
    assert.equal(await auto.isChecked(), false);
    assert.deepEqual(downloads, ["自动.txt", "手动.txt"]);
    proc.stdin.write("h");
    assert.equal((await lines.next()).value, "history verified");
    console.log(
      "Manual download, withdrawal, auto receive and deduplication passed",
    );
  } finally {
    proc.stdin.end();
    await browser?.close();
  }
})();
