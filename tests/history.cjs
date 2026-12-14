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
        total = 41;
      window.runtime = { EventsOn() {} };
      window.go = {
        main: {
          App: {
            Networks: async () => [],
            Listen: async (ip) => {
              online = ip !== "off";
            },
            ClearHistory: async () => {
              total = 0;
            },
            View: async (_, page) => ({
              Online: online,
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
    await button("停止接收").waitFor();
    const layout = () =>
      p
        .locator("section,.code,.pairline,.address,.listhead")
        .evaluateAll((els) =>
          els.map((e) => e.getBoundingClientRect().toJSON()),
        );
    const positions = await layout();
    await button("停止接收").click();
    await button("启动接收").waitFor();
    assert.deepEqual(await layout(), positions);
    assert.equal(await p.locator(".pairline b").innerText(), "123456");
    await button("启动接收").click();
    await button("停止接收").waitFor();
    assert.equal(await p.getByText("打开文件").count(), 0);
    const tab = (name) => p.getByRole("tab", { name }).click();
    await tab("传输记录");
    for (const [start, count] of [
      [0, 20],
      [20, 20],
      [40, 1],
    ]) {
      if (start) await button("下一页").click();
      await p.getByText(start + ".jpg", { exact: true }).waitFor();
      assert.equal(await p.getByText("打开文件").count(), count);
    }
    await button("上一页").click();
    await p.getByText("20.jpg", { exact: true }).waitFor();
    await tab("设置");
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
