const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROME,
    args: ["--no-proxy-server"],
  });
  try {
    let offset;
    for (let i = 0; i < 2; i++) {
      const p = await b.newPage();
      await p.goto(process.argv[2]);
      await p.waitForSelector("label");
      let interrupted;
      const first = new Promise((resolve) => (interrupted = resolve));
      await p.route("**/api/files/*", async (route) => {
        const r = route.request();
        if (r.method() == "PATCH") {
          const pos = Number(r.headers()["upload-offset"]);
          if (!i && pos) {
            interrupted();
            return route.abort();
          }
          if (i) offset = pos;
        }
        return route.continue();
      });
      await p.evaluate(() => {
        const input = document.querySelector("#drop input[type=file]"),
          dt = new DataTransfer();
        dt.items.add(
          new File([new Uint8Array(12000000)], "retry.bin", {
            lastModified: 12345,
          }),
        );
        input.files = dt.files;
        input.dispatchEvent(new Event("change"));
      });
      if (!i) await Promise.race([first, p.waitForTimeout(20000)]);
      else await p.getByText(/已完成/).waitFor({ timeout: 20000 });
      await p.close();
    }
    if (offset !== 8388608) throw Error("bad offset " + offset);
    console.log("browser close, rescan and reselect PASS", offset);
  } finally {
    await b.close();
  }
})();
