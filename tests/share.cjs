const { chromium } = require("playwright");
const { spawn } = require("node:child_process");
const { createInterface } = require("node:readline");
const fs = require("node:fs");
const assert = require("node:assert/strict");

(async () => {
  const proc = spawn("go", ["run", "tests/share.go"], { stdio: ["pipe", "pipe", "inherit"] });
  let browser;
  try {
    const lines = createInterface({ input: proc.stdout })[Symbol.asyncIterator]();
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
    await page.goto(url).catch(() => { throw new Error("Pairing page failed"); });
    const link = page.getByRole("link", { name: "下载" });
    const [file] = await Promise.all([page.waitForEvent("download"), link.click()]);
    assert.equal(file.suggestedFilename(), "测试 文件.txt");
    assert.equal(fs.readFileSync(await file.path(), "utf8"), "LanPick");
    proc.stdin.write("x");
    await link.waitFor({ state: "detached" });
    console.log("Browser download and withdrawal passed");
  } finally {
    proc.stdin.end();
    await browser?.close();
  }
})();
