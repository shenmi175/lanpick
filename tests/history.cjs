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
        address = "127.0.0.1",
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
            Networks: async () => [
              { Name: "Wi-Fi", IP: "127.0.0.1", Overlay: false },
              { Name: "tailscale0", IP: "100.80.0.5", Overlay: true },
            ],
            Listen: async (ip) => {
              online = ip !== "off";
              if (online && ip) address = ip;
            },
            ClearHistory: async () => {
              total = 0;
            },
            View: async (_, page) => ({
              Online: online,
              Shares: shares,
              Host: address + ":8787",
              PIN: "012345",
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
                State: i === 1 ? "sent" : i === 2 ? "shared" : "done",
                Outgoing: i === 1 || i === 2,
                Name: i + ".jpg",
                SentCount: i === 1 ? 2 : 0,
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
    assert.equal(await p.locator(".pairline b").textContent(), "012345");
    assert.ok(await p.locator(".manual").isHidden());
    assert.equal(await p.locator(".code img").count(), 0);
    await button("启动服务").click();
    await button("停止服务").waitFor();
    assert.equal(await p.getByText("打开文件", { exact: true }).count(), 0);
    const tab = (name) => p.getByRole("tab", { name }).click();
    assert.equal(await p.getByRole("tab").count(), 3);
    await p.locator(".pairline b").click();
    assert.equal(await p.evaluate(() => window.copied), "012345");
    await button("复制连接码").getByText("已复制").waitFor();
    await button("复制网址").click();
    await button("复制网址").getByText("已复制").waitFor();
    assert.equal(await button("复制连接码").getByText("已复制").count(), 0);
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
    // Some image drags provide a URI alone, without a Files entry.
    for (const selector of ["main", ".shareDrop b"]) {
      const prevented = await p.locator(selector).evaluate((target) => {
        const dataTransfer = new DataTransfer();
        dataTransfer.setData("text/uri-list", "file:///tmp/example.png");
        return ["dragenter", "dragover", "drop"].every((type) => {
          const event = new DragEvent(type, {
            bubbles: true,
            cancelable: true,
            dataTransfer,
          });
          target.dispatchEvent(event);
          return event.defaultPrevented;
        });
      });
      assert.ok(prevented);
      if (selector === "main") {
        await p.getByText("未发送文件，请将文件拖到虚线框内").waitFor();
        await button("关闭提示").click();
      }
      assert.equal(await p.getByRole("alert").count(), 0);
    }
    const sameIcons = async (selector, count) => {
      const icons = await p.locator(selector).evaluateAll((nodes) =>
        nodes.map((node) => {
          const { width, height } = node.getBoundingClientRect();
          return [width, height];
        }),
      );
      assert.equal(icons.length, count);
      assert.ok(
        icons.every(([w, h]) => w >= 20 && w === h && w === icons[0][0]),
      );
    };
    await sameIcons("aside [role=tab] svg, aside .help svg", 4);
    await sameIcons(".connect .destination > svg, main .shareDrop > svg", 2);
    const beforeShare = await layout();
    assert.equal(await p.locator(".flows .queue").count(), 2);
    await p.evaluate(() => window.dropFiles(0, 0, ["拖入.txt", "多选.txt"]));
    await p.getByText("多选.txt").waitFor();
    assert.deepEqual(await layout(), beforeShare);
    await p.getByRole("heading", { name: /接收队列/ }).waitFor();
    assert.equal(await p.locator(".code img").count(), 1);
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
    await sameIcons(".flows .line > svg", 2);
    assert.ok(
      await p.locator(".flows").evaluate((el) => {
        const [a, b] = Array.from(el.children, (c) =>
          c.getBoundingClientRect(),
        );
        return a.height === b.height && Math.abs(a.width - b.width) < 1;
      }),
    );
    await button("全部撤回").click();
    await p.getByText("拖入.txt").waitFor({ state: "detached" });
    await tab("收发文件");
    await button("选择文件").click();
    await p.getByText("示例.txt").waitFor();
    await button("撤回").click();
    await p.getByText("示例.txt").waitFor({ state: "detached" });
    await tab("传输记录");
    await p.getByRole("heading", { name: /收发记录/ }).waitFor();
    await sameIcons(".history .line > svg", 20);
    await p.getByText(/发送 · 已发送 2 次/).waitFor();
    await p.getByText(/发送 · 等待下载/).waitFor();
    await p
      .getByText(/接收 · 已完成/)
      .first()
      .waitFor();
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
    await sameIcons(".settings .line > svg", 6);
    assert.ok(
      await p
        .locator(".settings .line > .flex")
        .evaluateAll(
          (nodes) =>
            new Set(nodes.map((n) => n.getBoundingClientRect().left)).size ===
            1,
        ),
    );
    const interfaces = p.getByRole("combobox", { name: "网络接口" });
    await button("刷新网络接口").click();
    await interfaces.click();
    await p.getByRole("group", { name: "已有组网 / 隧道" }).waitFor();
    await p.getByRole("option", { name: /tailscale0/ }).click();
    await p.getByText("组网在线").waitFor();
    await tab("收发文件");
    await p.getByText("http://100.80.0.5:8787").waitFor();
    await button("复制网址").click();
    assert.equal(
      await p.evaluate(() => window.copied),
      "http://100.80.0.5:8787",
    );
    await tab("设置");
    await interfaces.press("Enter");
    await p.getByRole("option", { name: /Wi-Fi/ }).waitFor();
    await p.keyboard.press("Home");
    await p.keyboard.press("Enter");
    await p.getByText("服务在线", { exact: true }).waitFor();
    const appearance = p.getByRole("combobox", { name: "外观" });
    await appearance.click();
    await p.getByRole("option", { name: "深色" }).click();
    await p.waitForFunction(
      () => document.documentElement.dataset.mode === "dark",
    );
    await appearance.click();
    await p.keyboard.press("Escape");
    await p.waitForFunction(
      () => document.activeElement?.getAttribute("aria-label") === "外观",
    );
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
