// UI-only checks use a disposable Wails bridge. Persistence is tested in core/history_test.go.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME });
  try {
    const p = await b.newPage({ viewport: { width: 1000, height: 720 } });
    p.setDefaultTimeout(4000);
    await p.addInitScript(() => {
      let online = false,
        shares = [],
        total = 41;
      window.runtime = {
        EventsOn(name, fn) {
          if (name === "tasks") window.refreshTasks = fn;
        },
        OnFileDrop(fn, scoped) {
          if (scoped) window.dropFiles = fn;
        },
        ClipboardSetText(value) {
          window.copied = value;
          return true;
        },
      };
      window.go = {
        main: {
          App: {
            Version: async () => "1.2.0",
            CheckUpdate: async () => ({
              Available: true,
              Version: "1.3.0",
              Size: 123,
            }),
            InstallUpdate: async (v) => "已更新至 v" + v,
            DropFiles: async (paths) => {
              shares = paths.map((Name, ID) => ({ Name, ID, Size: 23 }));
            },
            UnshareAll: async () => {
              shares = [];
            },
            ShareFiles: async () => {
              shares = [{ ID: "sample", Name: "示例.txt", Size: 123 }];
            },
            Unshare: async (id) => {
              shares = shares.filter((file) => file.ID !== id);
            },
            Networks: async () => [],
            Listen: async (ip) => {
              online = ip !== "off";
            },
            ClearHistory: async () => {
              total = 0;
            },
            View: async (_, page) => ({
              Online: online,
              Shares: shares,
              Host: "127.0.0.1:8787",
              PIN: "123456",
              URL: "example",
              Expires: Date.now() / 1000 + 500,
              QR: "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='224' height='224'/>",
              Tasks: [],
              Total: total,
              Page: page,
              Pages: Math.ceil(total / 20),
              History: Array.from({ length: total }, (_, i) => ({
                ID: String(i),
                Final: "/test/" + i + ".jpg",
                State: "done",
                Size: 100,
                Updated: Date.now(),
              })).slice((page - 1) * 20, page * 20),
            }),
          },
        },
      };
    });
    await p.goto(pathToFileURL("dist/desktop/index.html").href);
    const button = (name) =>
      p.getByRole("button", { name, exact: true }).first();
    await button("停止服务").waitFor();
    const layout = () =>
      p
        .locator("section,.code,.pairline,.address,.listhead")
        .evaluateAll((els) =>
          els.map((e) => e.getBoundingClientRect().toJSON()),
        );
    // A burst of task notifications must never queue parallel bridge calls.
    await p.evaluate(() => {
      const app = window.go.main.App;
      const original = app.View;
      let inFlight = 0;
      window.maxRequests = window.calls = 0;
      app.View = async (...args) => {
        window.calls++;
        window.maxRequests = Math.max(window.maxRequests, ++inFlight);
        await new Promise((resolve) => setTimeout(resolve, 25));
        inFlight--;
        return original(...args);
      };
      for (let i = 0; i < 10; i++) window.refreshTasks();
    });
    await p.waitForFunction(() => window.calls >= 2);
    assert.deepEqual(
      await p.evaluate(() => [window.maxRequests, window.calls]),
      [1, 2],
    );
    await button("放大二维码").click();
    await p.getByRole("dialog", { name: "扫码连接" }).waitFor();
    await p.keyboard.press("Escape");
    await button("连接帮助").click();
    await button("知道了").click();
    const positions = await layout();
    await button("停止服务").click();
    await button("启动服务").waitFor();
    assert.deepEqual(await layout(), positions);
    assert.equal(await p.locator(".pairline b").textContent(), "123456");
    assert.ok(await p.locator(".manual").isHidden());
    assert.equal(await p.locator(".code img").count(), 0);
    await button("启动服务").click();
    await button("停止服务").waitFor();
    assert.equal(await p.getByText("打开文件", { exact: true }).count(), 0);
    const tab = (name) => p.getByRole("tab", { name }).click();
    await button("复制网址").click();
    assert.equal(
      await p.evaluate(() => window.copied),
      "http://127.0.0.1:8787",
    );
    assert.equal(
      await p
        .locator(".shareDrop")
        .evaluate((el) =>
          getComputedStyle(el).getPropertyValue("--wails-drop-target").trim(),
        ),
      "drop",
    );
    await p.evaluate(() => window.dropFiles(0, 0, ["拖入.txt", "多选.txt"]));
    await p.getByText("多选.txt").waitFor();
    await button("停止服务").click();
    await button("确认停止").waitFor();
    await button("取消").click();
    await p.setViewportSize({ width: 820, height: 630 });
    assert.ok(
      await p.evaluate(
        () =>
          document.documentElement.scrollWidth <= 820 &&
          [...document.querySelectorAll("[role=tab]")].every(
            (t) => t.clientHeight < 55,
          ),
      ),
    );
    await button("全部撤回").click();
    await p.getByText("拖入.txt").waitFor({ state: "detached" });
    await tab("发送文件");
    await button("选择文件").click();
    await p.getByText("示例.txt").waitFor();
    await button("撤回").click();
    await p.getByText("示例.txt").waitFor({ state: "detached" });
    await tab("传输记录");
    for (const [start, count] of [
      [0, 20],
      [20, 20],
      [40, 1],
    ]) {
      if (start) await button("下一页").click();
      await p.getByText(start + ".jpg", { exact: true }).waitFor();
      assert.equal(
        await p.getByText("打开文件", { exact: true }).count(),
        count,
      );
    }
    await button("上一页").click();
    await p.getByText("20.jpg", { exact: true }).waitFor();
    await tab("设置");
    await button("检查更新").click();
    await button("下载并更新").click();
    await p.getByText("已更新至 v1.3.0").waitFor();
    await button("清空记录").click();
    await button("取消").click();
    await button("清空记录").click();
    await button("确认清空").click();
    await tab("传输记录");
    await p.getByText("暂无传输记录").waitFor();
    console.log(
      "PASS: fixed layout, active queue, history 20/20/1, navigation and clear dialog",
    );
  } finally {
    await b.close();
  }
})();
